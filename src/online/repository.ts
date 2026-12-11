import { supabase } from "./config";
import { seed, type SaveData } from "../domain";
import { initialResearch } from "../research";
import { reconcileResearch } from "../research";
import { initialSave, reconcileSource } from "../persistence";
import {
  freshProfile,
  personalState,
  validateProfile,
  parseProfileBackup,
  type Profile,
  type ProfileDetails,
  type ProfileNavigation,
  type SharedContent,
  type ProfileBackup,
  type OnboardingState,
} from "../profiles";
import type { FileStore, ResearchFile } from "../research-files";
import { request, transaction } from "../storage";
import {
  postSchema,
  type CommunityGateway,
  type CommunityPost,
  type CommunitySession,
} from "../community";
import type { PlayerSummary } from "../academic";

type Pending = { profile: Profile; shared: SharedContent; operation: string };
type CloudDocument = Profile & {
  privateContent?: SharedContent;
  privateContentJson?: string;
};
function privateContent(document: CloudDocument | null | undefined) {
  return document?.privateContentJson
    ? (JSON.parse(document.privateContentJson) as SharedContent)
    : document?.privateContent;
}
const courseSource = structuredClone(seed);
export const cloudContent = (): SharedContent => ({
  curriculum: seed,
  source: courseSource,
  catalog: initialResearch().catalog,
  revision: 0,
});
function check(error: { message: string } | null) {
  if (error) throw Error(error.message);
}
function filePath(uid: string, id: string) {
  if (!/^[A-Za-z0-9_-]+$/.test(id)) throw Error("Invalid attachment ID.");
  return `${uid}/${id}.pdf`;
}
const fileIds = (p: Profile) => [
  ...new Set(Object.values(p.research.records).flatMap((r) => r.attachmentIds)),
];
/** Durable pending saves are isolated from the original local profile database. */
export class OnlineRepository {
  readonly community: OnlineCommunity;
  private readonly committed = new Map<number, string>();
  private constructor(
    readonly uid: string,
    private db: IDBDatabase,
  ) {
    this.community = new OnlineCommunity(this);
  }
  static async open(uid: string) {
    const r = indexedDB.open("road-to-30-online-drafts", 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore("drafts");
      r.result.createObjectStore("files");
    };
    return new OnlineRepository(uid, await request(r));
  }
  async pending(): Promise<Pending | undefined> {
    return transaction(this.db, ["drafts"], "readonly", (tx) =>
      request(tx.objectStore("drafts").get(this.uid)),
    );
  }
  async cloud(): Promise<CloudDocument | null> {
    const { data, error } = await supabase
      .from("mq_profiles")
      .select("document")
      .eq("user_id", this.uid)
      .maybeSingle();
    check(error);
    if (data?.document) {
      const doc = data.document as CloudDocument;
      this.committed.set(
        doc.revision,
        JSON.stringify(
          validateProfile(doc, privateContent(doc) ?? cloudContent()),
        ),
      );
    }
    return data?.document ?? null;
  }
  async load() {
    const remote = await this.cloud(),
      pending = await this.pending();
    const stored = pending?.shared ?? privateContent(remote) ?? cloudContent();
    const updated = reconcileSource(
      {
        ...initialSave(stored.curriculum),
        curriculum: stored.curriculum,
        source: stored.source,
      },
      seed,
    );
    const shared = {
      ...stored,
      curriculum: updated.curriculum,
      source: updated.source,
      catalog: reconcileResearch({
        ...initialResearch(),
        catalog: stored.catalog,
      }).catalog,
    };
    const p = pending?.profile ?? remote;
    return { shared, profiles: p ? [validateProfile(p, shared)] : [] };
  }
  async players(): Promise<PlayerSummary[]> {
    const { data, error } = await supabase
      .from("mq_player_summaries")
      .select("summary");
    check(error);
    return (data ?? [])
      .map((r) => r.summary as PlayerSummary)
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  subscribe(listener: () => void) {
    const channel = supabase
      .channel(`profile-${this.uid}-${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "mq_player_summaries" },
        listener,
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "mq_profiles",
          filter: `user_id=eq.${this.uid}`,
        },
        listener,
      )
      .subscribe();
    window.addEventListener("online", listener);
    return () => {
      void supabase.removeChannel(channel);
      window.removeEventListener("online", listener);
    };
  }
  private async commit(profile: Profile, shared: SharedContent) {
    const before = await this.pending();
    const operation =
      before &&
      JSON.stringify(before.profile) === JSON.stringify(profile) &&
      JSON.stringify(before.shared) === JSON.stringify(shared)
        ? before.operation
        : crypto.randomUUID();
    await transaction(this.db, ["drafts"], "readwrite", async (tx) => {
      tx.objectStore("drafts").put({ profile, shared, operation }, this.uid);
    });
    // Files must reach private durable storage before a save can refer to them.
    for (const id of fileIds(profile)) {
      const file = await this.files(this.uid).read(id);
      if (!file)
        throw Error("A PDF attachment is missing. Reattach it before saving.");
      await this.uploadFile(id, file);
    }
    const canonical = cloudContent();
    const customized =
      JSON.stringify(shared.curriculum) !==
        JSON.stringify(canonical.curriculum) ||
      JSON.stringify(shared.catalog) !== JSON.stringify(canonical.catalog);
    const document: CloudDocument = {
      ...profile,
      ...(customized ? { privateContentJson: JSON.stringify(shared) } : {}),
    };
    const { data, error } = await supabase.rpc("mq_save_profile", {
      p_document: document,
      p_expected_revision: profile.revision,
      p_operation: operation,
    });
    if (error)
      throw Error(
        error.code === "40001"
          ? "Another device has newer progress. Your pending save is preserved on this device. Export this session before loading the cloud version."
          : `Not synchronized: ${error.message}. Your pending save remains on this device.`,
      );
    const saved = validateProfile(data, shared);
    this.committed.set(saved.revision, JSON.stringify(saved));
    await transaction(this.db, ["drafts"], "readwrite", async (tx) => {
      tx.objectStore("drafts").delete(this.uid);
    });
    return { profile: saved, shared };
  }
  async save(
    p: Profile,
    shared: SharedContent,
    data: SaveData,
    navigation: ProfileNavigation,
  ) {
    const next = { ...p, ...personalState(data), navigation };
    const nextShared = {
      ...shared,
      curriculum: data.curriculum,
      source: data.source,
      catalog: data.research.catalog,
    };
    if (
      !(await this.pending()) &&
      JSON.stringify(next) === this.committed.get(p.revision) &&
      JSON.stringify(nextShared) === JSON.stringify(shared) &&
      p.revision > 0
    ) {
      const current = await this.cloud();
      if (!current)
        throw Error(
          "Cloud profile is unavailable. Export this session before reloading.",
        );
      return {
        profile: validateProfile(current, shared),
        shared: privateContent(current) ?? shared,
      };
    }
    return this.commit(next, nextShared);
  }
  async create(details: ProfileDetails) {
    if (await this.cloud())
      throw Error("This Google account already has a profile.");
    return (
      await this.commit(
        freshProfile(details, cloudContent(), this.uid),
        cloudContent(),
      )
    ).profile;
  }
  async edit(p: Profile, details: ProfileDetails) {
    const c = await this.load();
    return (await this.commit({ ...p, ...details }, c.shared)).profile;
  }
  async setOnboarding(p: Profile, status: OnboardingState["status"]) {
    const c = await this.load();
    return (
      await this.commit(
        {
          ...p,
          onboarding: {
            version: 1,
            status,
            updatedAt: new Date().toISOString(),
          },
        },
        c.shared,
      )
    ).profile;
  }
  files(profileId: string): FileStore {
    if (profileId !== this.uid)
      throw Error("Private attachments belong to the signed-in profile.");
    return {
      read: async (id) => {
        const cached: ResearchFile | undefined = await transaction(
          this.db,
          ["files"],
          "readonly",
          (tx) => request(tx.objectStore("files").get([this.uid, id])),
        );
        if (cached) return cached;
        const { data: meta, error } = await supabase
          .from("mq_files")
          .select("name")
          .eq("user_id", this.uid)
          .eq("id", id)
          .maybeSingle();
        check(error);
        if (!meta) return undefined;
        const download = await supabase.storage
          .from("research-pdfs")
          .download(filePath(this.uid, id));
        check(download.error);
        if (!download.data) throw Error("PDF download failed.");
        const bytes = new Uint8Array(await download.data.arrayBuffer());
        let binary = "";
        for (let i = 0; i < bytes.length; i += 8192)
          binary += String.fromCharCode(...bytes.slice(i, i + 8192));
        const file = { name: meta.name, data: btoa(binary) };
        await transaction(this.db, ["files"], "readwrite", async (tx) => {
          tx.objectStore("files").put(file, [this.uid, id]);
        });
        return file;
      },
      write: async (files) => {
        for (const [id, file] of Object.entries(files)) {
          filePath(this.uid, id);
          if (!file.data.startsWith("JVBERi0") || file.data.length > 36_000_000)
            throw Error("Choose a PDF smaller than 25 MB.");
          const prior = await this.files(this.uid).read(id);
          if (prior && prior.data !== file.data)
            throw Error(
              "An attachment with this ID already exists. Import stopped to protect the saved PDF.",
            );
          await transaction(this.db, ["files"], "readwrite", async (tx) => {
            tx.objectStore("files").put(file, [this.uid, id]);
          });
          await this.uploadFile(id, file);
        }
      },
    };
  }
  private async uploadFile(id: string, file: ResearchFile) {
    const path = filePath(this.uid, id);
    const { data: meta, error: metaError } = await supabase
      .from("mq_files")
      .select("id")
      .eq("user_id", this.uid)
      .eq("id", id)
      .maybeSingle();
    check(metaError);
    if (meta) return;
    const bytes = Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0));
    const upload = await supabase.storage
      .from("research-pdfs")
      .upload(path, new Blob([bytes], { type: "application/pdf" }), {
        upsert: false,
        contentType: "application/pdf",
      });
    if (upload.error) {
      const existing = await supabase.storage
        .from("research-pdfs")
        .download(path);
      check(existing.error);
      const old = new Uint8Array(await existing.data!.arrayBuffer());
      if (old.length !== bytes.length || old.some((v, i) => v !== bytes[i]))
        throw Error(
          "Attachment upload failed or conflicted. Existing PDF is protected.",
        );
    }
    const insert = await supabase
      .from("mq_files")
      .upsert(
        { user_id: this.uid, id, name: file.name },
        { onConflict: "user_id,id" },
      );
    check(insert.error);
  }
  async backup(): Promise<ProfileBackup> {
    const { shared, profiles } = await this.load();
    if (!profiles.length) throw Error("Create or import a profile first.");
    const files: Record<string, ResearchFile> = {};
    for (const id of fileIds(profiles[0])) {
      const f = await this.files(this.uid).read(id);
      if (!f) throw Error("Missing PDF.");
      files[id] = f;
    }
    return {
      kind: "road-to-30-profiles",
      version: 1,
      exportedAt: new Date().toISOString(),
      shared,
      profiles,
      files: { [this.uid]: files },
    };
  }
  async restore(raw: unknown) {
    const backup = parseProfileBackup(raw);
    if (backup.profiles.length !== 1)
      throw Error("Export a personal backup containing just your profile.");
    const source = backup.profiles[0],
      current = await this.cloud();
    await this.files(this.uid).write(backup.files[source.id] ?? {});
    // Bind imported state to the authenticated owner, never to a user-supplied identity.
    const profile = {
      ...source,
      // Importing another owner's backup cannot grant public-display consent.
      publicSummaryConsent: current?.publicSummaryConsent === true,
      id: this.uid,
      revision: current?.revision ?? 0,
    };
    await this.commit(profile, backup.shared);
  }
  async remove(p: Profile) {
    const { data, error } = await supabase.functions.invoke("delete-profile", {
      body: { revision: p.revision },
    });
    check(error);
    if (!data?.deleted)
      throw Error(
        data?.error ??
          "Profile deletion was not completed. Retry to finish removing private PDFs.",
      );
    await transaction(this.db, ["drafts", "files"], "readwrite", async (tx) => {
      tx.objectStore("drafts").delete(this.uid);
      tx.objectStore("files").delete(
        IDBKeyRange.bound([this.uid, ""], [this.uid, "\uffff"]),
      );
    });
  }
  async discardPending() {
    await transaction(this.db, ["drafts"], "readwrite", async (tx) => {
      tx.objectStore("drafts").delete(this.uid);
    });
  }
  async clearCache() {
    await transaction(this.db, ["files"], "readwrite", async (tx) => {
      tx.objectStore("files").delete(
        IDBKeyRange.bound([this.uid, ""], [this.uid, "\uffff"]),
      );
    });
  }
  close() {
    this.db.close();
  }
}

class OnlineCommunity implements CommunityGateway {
  readonly scope = "shared" as const;
  constructor(private repo: OnlineRepository) {}
  async list() {
    const [{ data, error }, players] = await Promise.all([
      supabase
        .from("mq_posts")
        .select("*")
        .order("created_at", { ascending: false }),
      this.repo.players(),
    ]);
    check(error);
    return (data ?? []).map((r) => {
      const author = players.find((p) => p.id === r.author_id);
      return postSchema.parse({
        id: r.id,
        author: {
          id: r.author_id,
          name: author?.name ?? "Former player",
          avatarId: author?.avatarId ?? "astronaut-male",
        },
        body: r.body,
        category: r.category,
        parentId: r.parent_id,
        createdAt: new Date(r.created_at).toISOString(),
        updatedAt: new Date(r.updated_at).toISOString(),
        revision: r.revision,
        sequence: r.sequence,
        deleted: r.deleted,
      });
    });
  }
  async connect(): Promise<CommunitySession> {
    const own = (await this.repo.players()).find((p) => p.id === this.repo.uid);
    if (!own) throw Error("Create your profile first.");
    const modify = async (
      id: string,
      revision: number,
      body: string,
      category: CommunityPost["category"],
      remove: boolean,
    ) => {
      const { error } = await supabase.rpc("mq_edit_post", {
        p_id: id,
        p_revision: revision,
        p_body: body,
        p_category: category,
        p_delete: remove,
      });
      check(error);
    };
    return {
      identity: { id: own.id, name: own.name, avatarId: own.avatarId },
      post: async (d) => {
        const { data, error } = await supabase.rpc("mq_publish", {
          p_operation: d.operationId,
          p_body: d.body,
          p_category: d.category ?? "General",
          p_parent: d.parentId ?? null,
        });
        check(error);
        const p = (await this.list()).find((p) => p.id === data);
        if (!p) throw Error("Message saved but could not be reloaded.");
        return p;
      },
      edit: (id, body, category, revision) =>
        modify(id, revision, body, category, false),
      remove: (id, revision) => modify(id, revision, "", "General", true),
    };
  }
  async readThrough() {
    const { data, error } = await supabase
      .from("mq_read_cursors")
      .select("sequence")
      .eq("user_id", this.repo.uid)
      .maybeSingle();
    check(error);
    return data?.sequence ?? 0;
  }
  async markRead(_reader: string, sequence: number) {
    const { error } = await supabase
      .from("mq_read_cursors")
      .upsert({ user_id: this.repo.uid, sequence });
    check(error);
  }
  subscribe(listener: () => void) {
    const ch = supabase
      .channel(`board-${crypto.randomUUID()}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "mq_posts" },
        listener,
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }
}
