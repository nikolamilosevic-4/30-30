import { z } from "zod";
import { AVATARS } from "./avatars";
import { request, transaction } from "./storage";
import type { Profile } from "./profiles";

export const COMMUNITY_CATEGORIES = [
  "General",
  "Study Tip",
  "Question",
  "Encouragement",
  "Resource",
] as const;
const identitySchema = z.object({
  id: z.string().regex(/^[\w-]+$/),
  name: z.string().min(1).max(101),
  avatarId: z.string().refine((id) => AVATARS.some((a) => a.id === id)),
});
export type CommunityIdentity = z.infer<typeof identitySchema>;
export const postSchema = z
  .object({
    id: z.string().uuid(),
    author: identitySchema,
    body: z.string().max(6000),
    category: z.enum(COMMUNITY_CATEGORIES),
    parentId: z.string().uuid().nullable(),
    createdAt: z.string().datetime(),
    updatedAt: z.string().datetime(),
    revision: z.number().int().nonnegative(),
    sequence: z.number().int().positive(),
    deleted: z.boolean().default(false),
  })
  .refine((p) => p.deleted || !!p.body.trim(), "Enter a message.");
export type CommunityPost = z.infer<typeof postSchema>;
export const communitySnapshotSchema = z
  .object({
    posts: z.array(postSchema),
    seen: z.record(z.string(), z.number().int().nonnegative()).default({}),
  })
  .superRefine((snapshot, ctx) => {
    const ids = new Set(snapshot.posts.map((p) => p.id));
    if (ids.size !== snapshot.posts.length)
      ctx.addIssue({
        code: "custom",
        message: "Duplicate community message IDs.",
      });
    for (const post of snapshot.posts)
      if (post.parentId) {
        const parent = snapshot.posts.find((p) => p.id === post.parentId);
        if (!parent || parent.parentId)
          ctx.addIssue({
            code: "custom",
            message: "Reply must reference a top-level message.",
          });
      }
  });
export type CommunitySnapshot = z.infer<typeof communitySnapshotSchema>;
const draftSchema = z.object({
  operationId: z.string().uuid(),
  body: z.string().trim().min(1, "Enter a message.").max(6000),
  category: z.enum(COMMUNITY_CATEGORIES).default("General"),
  parentId: z.string().uuid().nullable().default(null),
});
export type CommunityDraft = z.input<typeof draftSchema>;
export interface CommunitySession {
  readonly identity: CommunityIdentity;
  post(draft: CommunityDraft): Promise<CommunityPost>;
  edit(
    id: string,
    body: string,
    category: CommunityPost["category"],
    revision: number,
  ): Promise<void>;
  remove(id: string, revision: number): Promise<void>;
}
/** Online adapters derive identity from a verified server session, never a draft's author. */
export interface CommunityGateway {
  readonly scope: "local" | "shared";
  list(): Promise<CommunityPost[]>;
  board?(open: boolean, reader: string, older?: boolean): Promise<{
    posts: CommunityPost[];
    seen: number;
    unread: number;
    more: boolean;
  }>;
  connect(localProfileId?: string): Promise<CommunitySession>;
  readThrough(reader: string): Promise<number>;
  markRead(reader: string, sequence: number): Promise<void>;
  subscribe(listener: () => void): () => void;
}
export async function exportCommunity(
  tx: IDBTransaction,
): Promise<CommunitySnapshot> {
  const posts = (await request(
    tx.objectStore("community").getAll(),
  )) as CommunityPost[];
  const store = tx.objectStore("communityMeta"),
    keys = await request(store.getAllKeys()),
    values = await request(store.getAll());
  const seen: Record<string, number> = {};
  keys.forEach((key, i) => {
    if (typeof key === "string" && key.startsWith("seen:"))
      seen[key.slice(5)] = values[i];
  });
  return { posts, seen };
}
export async function restoreCommunity(
  tx: IDBTransaction,
  snapshot: CommunitySnapshot,
) {
  const store = tx.objectStore("community"),
    meta = tx.objectStore("communityMeta");
  let sequence =
    ((await request(meta.get("sequence"))) as number | undefined) ?? 0;
  for (const post of snapshot.posts) {
    const existing = (await request(store.get(post.id))) as
      CommunityPost | undefined;
    if (
      !existing ||
      post.updatedAt > existing.updatedAt ||
      (post.updatedAt === existing.updatedAt &&
        post.revision > existing.revision)
    )
      store.put({ ...post, sequence: ++sequence }, post.id);
  }
  meta.put(sequence, "sequence");
  // Read cursors are local ordering, so importing a backup never hides unseen messages.
}

export class LocalCommunity implements CommunityGateway {
  readonly scope = "local" as const;
  constructor(
    private db: IDBDatabase,
    private changed: () => void,
    public subscribe: (listener: () => void) => () => void,
  ) {}
  async list() {
    const posts = (await transaction(this.db, ["community"], "readonly", (tx) =>
      request(tx.objectStore("community").getAll()),
    )) as CommunityPost[];
    return posts.sort(
      (a, b) =>
        b.createdAt.localeCompare(a.createdAt) || b.sequence - a.sequence,
    );
  }
  async connect(profileId?: string): Promise<CommunitySession> {
    const p = (await transaction(this.db, ["profiles"], "readonly", (tx) =>
      request(tx.objectStore("profiles").get(profileId ?? "")),
    )) as Profile | undefined;
    if (!p) throw Error("Select your profile before posting.");
    const identity = {
      id: p.id,
      name: `${p.firstName} ${p.lastName}`.trim(),
      avatarId: p.avatarId,
    };
    return {
      identity,
      post: (draft) => this.publish(p.id, draft),
      edit: (id, body, category, revision) =>
        this.modify(p.id, id, revision, { body, category }),
      remove: (id, revision) => this.modify(p.id, id, revision, null),
    };
  }
  private async publish(actor: string, input: CommunityDraft) {
    const draft = draftSchema.parse(input);
    const post = await transaction(
      this.db,
      ["community", "communityMeta", "profiles"],
      "readwrite",
      async (tx) => {
        const profile = (await request(
          tx.objectStore("profiles").get(actor),
        )) as Profile | undefined;
        if (!profile) throw Error("Profile no longer exists.");
        const store = tx.objectStore("community"),
          meta = tx.objectStore("communityMeta");
        const existing = (await request(store.get(draft.operationId))) as
          CommunityPost | undefined;
        if (existing) {
          if (
            existing.author.id !== actor ||
            existing.body !== draft.body ||
            existing.parentId !== draft.parentId ||
            existing.category !== draft.category ||
            existing.deleted
          )
            throw Error("This submission ID has already been used.");
          return existing;
        }
        if (draft.parentId) {
          const parent = (await request(store.get(draft.parentId))) as
            CommunityPost | undefined;
          if (!parent || parent.parentId || parent.deleted)
            throw Error(
              "This conversation is no longer available for replies.",
            );
        }
        const all = (await request(store.getAll())) as CommunityPost[];
        const repeated = all.find(
          (p) =>
            !p.deleted &&
            p.author.id === actor &&
            p.body === draft.body &&
            p.parentId === draft.parentId &&
            p.category === draft.category &&
            Date.now() - Date.parse(p.createdAt) < 3000,
        );
        if (repeated) return repeated;
        const sequence =
          (((await request(meta.get("sequence"))) as number | undefined) ?? 0) +
          1;
        const now = new Date().toISOString();
        const value: CommunityPost = {
          id: draft.operationId,
          body: draft.body,
          category: draft.category,
          parentId: draft.parentId,
          author: {
            id: actor,
            name: `${profile.firstName} ${profile.lastName}`.trim(),
            avatarId: profile.avatarId,
          },
          createdAt: now,
          updatedAt: now,
          revision: 0,
          sequence,
          deleted: false,
        };
        store.add(value, value.id);
        meta.put(sequence, "sequence");
        return value;
      },
    );
    this.changed();
    return post;
  }
  private async modify(
    actor: string,
    id: string,
    revision: number,
    patch: { body: string; category: CommunityPost["category"] } | null,
  ) {
    const parsed = patch && draftSchema.parse({ ...patch, operationId: id });
    await transaction(
      this.db,
      ["community", "communityMeta", "profiles"],
      "readwrite",
      async (tx) => {
        const store = tx.objectStore("community"),
          meta = tx.objectStore("communityMeta");
        const post = (await request(store.get(id))) as
          CommunityPost | undefined;
        if (
          !(await request(tx.objectStore("profiles").get(actor))) ||
          !post ||
          post.author.id !== actor
        )
          throw Error("You can only change your own messages.");
        if (post.revision !== revision || post.deleted)
          throw Error("This message changed. Refresh before editing.");
        const sequence =
          (((await request(meta.get("sequence"))) as number | undefined) ?? 0) +
          1;
        store.put(
          {
            ...post,
            body: parsed?.body ?? "",
            category: parsed?.category ?? post.category,
            deleted: !patch,
            revision: post.revision + 1,
            sequence,
            updatedAt: new Date().toISOString(),
          },
          id,
        );
        meta.put(sequence, "sequence");
      },
    );
    this.changed();
  }
  async readThrough(reader: string) {
    return (
      ((await transaction(this.db, ["communityMeta"], "readonly", (tx) =>
        request(tx.objectStore("communityMeta").get(`seen:${reader}`)),
      )) as number | undefined) ?? 0
    );
  }
  async markRead(reader: string, sequence: number) {
    if (!Number.isSafeInteger(sequence) || sequence < 0)
      throw Error("Invalid read cursor.");
    await transaction(this.db, ["communityMeta"], "readwrite", async (tx) => {
      const store = tx.objectStore("communityMeta");
      const current =
        ((await request(store.get(`seen:${reader}`))) as number | undefined) ??
        0;
      store.put(Math.max(current, sequence), `seen:${reader}`);
    });
  }
}
