import { z } from "zod";
import { AVATARS } from "./avatars";
import { WORLD_IDS, seed, parseCurriculum, type SaveData } from "./domain";
import {
  initialSave,
  loadSave,
  progressSchema,
  settingsSchema,
  defaultSettings,
  reconcileSource,
} from "./persistence";
import {
  initialResearch,
  reconcileResearch,
  researchCatalogSchema,
  researchStateSchema,
  type ResearchState,
} from "./research";
import { fileStore, type FileStore, type ResearchFile } from "./research-files";
import { synchronizeRegions } from "./regions";
import { request, transaction } from "./storage";
import { localProfileName } from "./local-rules";
import { GROUP_PLAYER_LIMIT } from "./shared-platform";
import {
  LocalCommunity,
  communitySnapshotSchema,
  exportCommunity,
  restoreCommunity,
  type CommunitySnapshot,
} from "./community";

export const PROFILE_DB = "road-to-30-profiles";
export const MAX_PROFILES = GROUP_PLAYER_LIMIT;
export const navigationSchema = z.object({
  worldId: z.string().nullable().default(null),
  destinationId: z.string().nullable().default(null),
  region: z.number().int().min(0).default(0),
  mode: z.enum(["atlas", "region", "explore"]).default("explore"),
  panelsHidden: z.boolean().default(false),
});
export type ProfileNavigation = z.infer<typeof navigationSchema>;
export const profileDetailsSchema = z.object({
  // Absence means private; old profiles and backups never acquire consent implicitly.
  publicSummaryConsent: z.boolean().optional(),
  firstName: z.string().trim().min(1, "Enter a first name.").max(40),
  lastName: z.string().trim().max(60),
  avatarId: z
    .string()
    .refine((id) => AVATARS.some((a) => a.id === id), "Choose an avatar."),
  subjectIds: z
    .array(
      z
        .string()
        .refine((id) => WORLD_IDS.includes(id), "Choose an existing course."),
    )
    .min(1, "Select at least one course.")
    .max(WORLD_IDS.length)
    .refine((ids) => new Set(ids).size === ids.length),
});
export type ProfileDetails = z.infer<typeof profileDetailsSchema>;
export const onboardingSchema = z
  .object({
    version: z.literal(1).default(1),
    status: z
      .enum(["existing", "pending", "started", "completed", "skipped"])
      .default("existing"),
    updatedAt: z.string().default(""),
  })
  .default({ version: 1, status: "existing", updatedAt: "" });
export type OnboardingState = z.infer<typeof onboardingSchema>;
export interface Profile extends ProfileDetails {
  id: string;
  createdAt: string;
  savedAt: string;
  revision: number;
  progress: SaveData["progress"];
  settings: SaveData["settings"];
  research: Omit<ResearchState, "catalog">;
  navigation: ProfileNavigation;
  onboarding: OnboardingState;
}
export interface SharedContent {
  curriculum: SaveData["curriculum"];
  source: SaveData["source"];
  catalog: ResearchState["catalog"];
  revision: number;
}
export interface ProfileCollection {
  shared: SharedContent;
  profiles: Profile[];
}
export interface ProfileBackup extends ProfileCollection {
  kind: "road-to-30-profiles";
  version: 1;
  exportedAt: string;
  files: Record<string, Record<string, ResearchFile>>;
  community?: CommunitySnapshot;
}
const profileSchema = profileDetailsSchema.extend({
  id: z.string().regex(/^[\w-]+$/),
  createdAt: z.string(),
  savedAt: z.string(),
  revision: z.number().int().nonnegative(),
  progress: z.unknown(),
  settings: z.unknown(),
  research: z.unknown(),
  navigation: navigationSchema,
  onboarding: onboardingSchema,
});
const pdfSchema = z.object({
  name: z.string(),
  data: z
    .string()
    .startsWith("JVBERi0")
    .regex(/^[A-Za-z0-9+/]*={0,2}$/),
});
export function composeSave(shared: SharedContent, p: Profile): SaveData {
  return {
    version: 1,
    curriculum: shared.curriculum,
    source: shared.source,
    progress: p.progress,
    settings: p.settings,
    research: { ...p.research, catalog: shared.catalog },
    savedAt: p.savedAt,
  };
}
export function personalState(save: SaveData) {
  const { records, aliases, splits } = save.research;
  const research = { records, aliases, splits };
  return { progress: save.progress, settings: save.settings, research };
}
export function freshProfile(
  details: ProfileDetails,
  shared: SharedContent,
  id: string = crypto.randomUUID(),
): Profile {
  const now = new Date().toISOString();
  void shared;
  return {
    ...profileDetailsSchema.parse(details),
    id,
    createdAt: now,
    savedAt: now,
    revision: 0,
    settings: defaultSettings(),
    progress: { tasks: {}, registered: {}, exams: {}, dateOverrides: {} },
    research: { records: {}, aliases: {}, splits: {} },
    navigation: navigationSchema.parse({}),
    onboarding: { version: 1, status: "pending", updatedAt: now },
  };
}
export function validateProfile(
  value: unknown,
  shared: SharedContent,
): Profile {
  const p = profileSchema.parse(value) as Profile;
  // Shared curricula are validated once per collection, not twice per player.
  const { records, aliases, splits } = researchStateSchema.parse({
    ...p.research,
    catalog: shared.catalog,
  });
  return {
    ...p,
    progress: progressSchema.parse(p.progress),
    settings: settingsSchema.parse(p.settings),
    research: { records, aliases, splits },
  };
}
export function parseProfileBackup(raw: unknown): ProfileBackup {
  const b = z
    .object({
      kind: z.literal("road-to-30-profiles"),
      version: z.literal(1),
      exportedAt: z.string(),
      shared: z.object({
        curriculum: z.unknown(),
        source: z.unknown(),
        catalog: researchCatalogSchema,
        revision: z.number().int().nonnegative(),
      }),
      profiles: z.array(z.unknown()).min(1).max(MAX_PROFILES),
      files: z.record(z.string(), z.record(z.string(), pdfSchema)),
      community: communitySnapshotSchema.optional(),
    })
    .parse(raw);
  const shared: SharedContent = {
    ...b.shared,
    curriculum: parseCurriculum(b.shared.curriculum),
    source: parseCurriculum(b.shared.source),
  };
  const profiles = b.profiles.map((p) => validateProfile(p, shared));
  if (new Set(profiles.map((p) => p.id)).size !== profiles.length)
    throw Error("Backup contains duplicate profile IDs.");
  for (const p of profiles)
    for (const id of attachmentIds(p))
      if (!b.files[p.id]?.[id])
        throw Error("Backup is missing a research PDF attachment.");
  return { ...b, shared, profiles };
}
const attachmentIds = (p: Profile) => [
  ...new Set(Object.values(p.research.records).flatMap((r) => r.attachmentIds)),
];
function mergeMissing(current: unknown, incoming: unknown): unknown {
  if (
    Array.isArray(current) &&
    Array.isArray(incoming) &&
    [...current, ...incoming].every(
      (x) => x && typeof x === "object" && "id" in x,
    )
  )
    return [
      ...current.map((x) =>
        mergeMissing(x, incoming.find((y) => y.id === x.id) ?? x),
      ),
      ...incoming.filter((y) => !current.some((x) => x.id === y.id)),
    ];
  if (
    current &&
    incoming &&
    typeof current === "object" &&
    typeof incoming === "object" &&
    !Array.isArray(current) &&
    !Array.isArray(incoming)
  ) {
    const a = current as Record<string, unknown>,
      b = incoming as Record<string, unknown>;
    return Object.fromEntries(
      [...new Set([...Object.keys(a), ...Object.keys(b)])].map((k) => [
        k,
        k in a ? mergeMissing(a[k], b[k]) : b[k],
      ]),
    );
  }
  return current;
}
export class ProfileRepository {
  private listeners = new Set<() => void>();
  private channel: BroadcastChannel | null;
  readonly community: LocalCommunity;
  private constructor(private db: IDBDatabase) {
    this.channel =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel(`${db.name}:changes`);
    if (this.channel)
      this.channel.onmessage = () => this.listeners.forEach((f) => f());
    this.community = new LocalCommunity(
      db,
      () => this.changed(),
      (f) => this.subscribe(f),
    );
  }
  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  private changed() {
    this.listeners.forEach((f) => f());
    this.channel?.postMessage("invalidate");
  }
  static async open(name = PROFILE_DB) {
    const r = indexedDB.open(name, 2);
    r.onupgradeneeded = () => {
      for (const s of [
        "shared",
        "profiles",
        "files",
        "meta",
        "community",
        "communityMeta",
      ])
        if (!r.result.objectStoreNames.contains(s))
          r.result.createObjectStore(s);
    };
    const db = await request(r);
    db.onversionchange = () => db.close();
    return new ProfileRepository(db);
  }
  close() {
    this.channel?.close();
    this.listeners.clear();
    this.db.close();
  }
  async initialize(
    storage: Pick<Storage, "getItem">,
    legacyFiles: FileStore = fileStore,
  ) {
    if (
      await transaction(this.db, ["meta"], "readonly", (tx) =>
        request(tx.objectStore("meta").get("initialized")),
      )
    )
      return this.load();
    // Read and validate everything first. A failed migration never writes an empty substitute.
    const old = loadSave(storage);
    const files: Record<string, ResearchFile> = {};
    for (const id of new Set(
      Object.values(old.research.records).flatMap((r) => r.attachmentIds),
    )) {
      const file = old.researchFiles?.[id] ?? (await legacyFiles.read(id));
      if (!file)
        throw Error(
          "An existing PDF is missing. Restore the original backup before migration.",
        );
      files[id] = pdfSchema.parse(file);
    }
    const shared: SharedContent = {
      curriculum: old.curriculum,
      source: old.source,
      catalog: old.research.catalog,
      revision: 0,
    };
    const p: Profile = {
      ...freshProfile(
        {
          firstName: localProfileName,
          lastName: "",
          avatarId: "gym",
          subjectIds: WORLD_IDS.slice(0, 5),
        },
        shared,
        localProfileName.toLowerCase(),
      ),
      ...personalState(old),
      savedAt: old.savedAt,
      onboarding: { version: 1, status: "existing", updatedAt: "" },
    };
    await transaction(
      this.db,
      ["shared", "profiles", "files", "meta"],
      "readwrite",
      async (tx) => {
        if (await request(tx.objectStore("meta").get("initialized"))) return;
        tx.objectStore("shared").put(shared, "content");
        tx.objectStore("profiles").put(p, p.id);
        for (const [id, file] of Object.entries(files))
          tx.objectStore("files").put(file, [p.id, id]);
        tx.objectStore("meta").put(
          { version: 1, migratedAt: new Date().toISOString() },
          "initialized",
        );
      },
    );
    return this.load();
  }
  async load(): Promise<ProfileCollection> {
    return transaction(
      this.db,
      ["shared", "profiles"],
      "readwrite",
      async (tx) => {
        const raw = (await request(
          tx.objectStore("shared").get("content"),
        )) as SharedContent;
        if (!raw)
          throw Error(
            "Shared curriculum is missing. Restore an all-profile backup.",
          );
        // Reconcile source additions once, without applying seed completions to any profile.
        const base = initialSave(raw.curriculum);
        const next = reconcileSource(
          { ...base, curriculum: raw.curriculum, source: raw.source },
          seed,
        );
        const catalog = reconcileResearch({
          ...initialResearch(),
          catalog: raw.catalog,
        }).catalog;
        const changed =
          next.curriculum !== raw.curriculum ||
          JSON.stringify(catalog) !== JSON.stringify(raw.catalog);
        const shared: SharedContent = {
          curriculum: parseCurriculum(next.curriculum),
          source: parseCurriculum(next.source),
          catalog,
          revision: raw.revision + (changed ? 1 : 0),
        };
        if (changed) tx.objectStore("shared").put(shared, "content");
        const profiles = (
          await request(tx.objectStore("profiles").getAll())
        ).map((p) => validateProfile(p, shared));
        profiles.sort(
          (a, b) =>
            a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
        );
        return { shared, profiles };
      },
    );
  }
  files(profileId: string): FileStore {
    return {
      read: (id) =>
        transaction(this.db, ["files"], "readonly", (tx) =>
          request(tx.objectStore("files").get([profileId, id])),
        ),
      write: (files) =>
        transaction(this.db, ["files", "profiles"], "readwrite", async (tx) => {
          if (!(await request(tx.objectStore("profiles").get(profileId))))
            throw Error("Profile no longer exists.");
          for (const [id, file] of Object.entries(files))
            tx.objectStore("files").put(pdfSchema.parse(file), [profileId, id]);
        }),
    };
  }
  async create(details: ProfileDetails) {
    const result = await transaction(
      this.db,
      ["profiles", "shared"],
      "readwrite",
      async (tx) => {
        if ((await request(tx.objectStore("profiles").count())) >= MAX_PROFILES)
          throw Error(`Maximum of ${MAX_PROFILES} profiles reached.`);
        const shared = (await request(
          tx.objectStore("shared").get("content"),
        )) as SharedContent;
        const p = freshProfile(details, shared);
        tx.objectStore("profiles").add(p, p.id);
        return p;
      },
    );
    this.changed();
    return result;
  }
  async edit(p: Profile, details: ProfileDetails) {
    const result = await transaction(
      this.db,
      ["profiles"],
      "readwrite",
      async (tx) => {
        const current = (await request(
          tx.objectStore("profiles").get(p.id),
        )) as Profile | undefined;
        if (!current || current.revision !== p.revision)
          throw Error(
            "Profile changed in another tab. Reopen it before editing.",
          );
        const next = {
          ...current,
          ...profileDetailsSchema.parse(details),
          revision: current.revision + 1,
          savedAt: new Date().toISOString(),
        };
        if (
          next.navigation.worldId &&
          !next.subjectIds.includes(next.navigation.worldId)
        )
          next.navigation = { ...next.navigation, worldId: null };
        tx.objectStore("profiles").put(next, next.id);
        return next;
      },
    );
    this.changed();
    return result;
  }
  async save(
    p: Profile,
    shared: SharedContent,
    data: SaveData,
    navigation: ProfileNavigation,
  ) {
    const changed =
      data.curriculum !== shared.curriculum ||
      data.source !== shared.source ||
      data.research.catalog !== shared.catalog;
    const nextShared: SharedContent = {
      curriculum: data.curriculum,
      source: data.source,
      catalog: data.research.catalog,
      revision: shared.revision + (changed ? 1 : 0),
    };
    const next: Profile = {
      ...p,
      ...personalState(data),
      navigation: navigationSchema.parse(navigation),
      revision: p.revision + 1,
      savedAt: new Date().toISOString(),
    };
    await transaction(
      this.db,
      ["profiles", "shared", "files"],
      "readwrite",
      async (tx) => {
        const current = (await request(
          tx.objectStore("profiles").get(p.id),
        )) as Profile | undefined;
        if (!current || current.revision !== p.revision)
          throw Error(
            "This profile changed in another tab. Export this session before reloading. The saved profile has not been overwritten.",
          );
        if (changed) {
          const content = (await request(
            tx.objectStore("shared").get("content"),
          )) as SharedContent;
          if (content.revision !== shared.revision)
            throw Error(
              "Curriculum changed in another tab. Reload before editing it.",
            );
          parseCurriculum(nextShared.curriculum);
          researchStateSchema.parse(data.research);
          tx.objectStore("shared").put(nextShared, "content");
        }
        for (const id of attachmentIds(next))
          if (!(await request(tx.objectStore("files").get([p.id, id]))))
            throw Error(
              "A PDF attachment could not be saved. Reattach it before saving.",
            );
        tx.objectStore("profiles").put(next, p.id);
      },
    );
    this.changed();
    return { profile: next, shared: nextShared };
  }
  async setOnboarding(p: Profile, status: OnboardingState["status"]) {
    const next = await transaction(
      this.db,
      ["profiles"],
      "readwrite",
      async (tx) => {
        const current = (await request(
          tx.objectStore("profiles").get(p.id),
        )) as Profile | undefined;
        if (!current || current.revision !== p.revision)
          throw Error(
            "Profile changed in another tab. Reopen it before continuing the tour.",
          );
        const now = new Date().toISOString();
        const next = {
          ...current,
          onboarding: onboardingSchema.parse({
            version: 1,
            status,
            updatedAt: now,
          }),
          revision: current.revision + 1,
          savedAt: now,
        };
        tx.objectStore("profiles").put(next, p.id);
        return next;
      },
    );
    this.changed();
    return next;
  }
  async remove(p: Profile) {
    await transaction(
      this.db,
      ["profiles", "files"],
      "readwrite",
      async (tx) => {
        const current = (await request(
          tx.objectStore("profiles").get(p.id),
        )) as Profile | undefined;
        if (!current || current.revision !== p.revision)
          throw Error(
            "Profile changed. Reopen Manage Profiles before deleting.",
          );
        tx.objectStore("profiles").delete(p.id);
        tx.objectStore("files").delete(
          IDBKeyRange.bound([p.id, ""], [p.id, "\uffff"]),
        );
      },
    );
    this.changed();
  }
  async backup(id?: string): Promise<ProfileBackup> {
    return transaction(
      this.db,
      ["shared", "profiles", "files", "community", "communityMeta"],
      "readonly",
      async (tx) => {
        const shared = (await request(
          tx.objectStore("shared").get("content"),
        )) as SharedContent;
        const all = (await request(
          tx.objectStore("profiles").getAll(),
        )) as Profile[];
        const profiles = id ? all.filter((p) => p.id === id) : all;
        if (!profiles.length) throw Error("No profiles to export.");
        const files: ProfileBackup["files"] = {};
        for (const p of profiles) {
          files[p.id] = {};
          for (const key of attachmentIds(p)) {
            const f = (await request(
              tx.objectStore("files").get([p.id, key]),
            )) as ResearchFile | undefined;
            if (!f)
              throw Error(
                "A saved PDF is missing. Reattach it before exporting.",
              );
            files[p.id][key] = f;
          }
        }
        return {
          kind: "road-to-30-profiles",
          version: 1,
          exportedAt: new Date().toISOString(),
          shared,
          profiles,
          files,
          ...(!id ? { community: await exportCommunity(tx) } : {}),
        };
      },
    );
  }
  async restore(raw: unknown, targetId?: string) {
    const backup = parseProfileBackup(raw);
    if (targetId && backup.profiles.length !== 1)
      throw Error("Choose a single-profile backup.");
    await transaction(
      this.db,
      ["profiles", "shared", "files", "meta", "community", "communityMeta"],
      "readwrite",
      async (tx) => {
        const current = (await request(
          tx.objectStore("profiles").getAll(),
        )) as Profile[];
        if (targetId && !current.some((p) => p.id === targetId))
          throw Error("Target profile no longer exists.");
        const ids = new Set(current.map((p) => p.id));
        backup.profiles.forEach((p) => ids.add(targetId ?? p.id));
        if (ids.size > MAX_PROFILES)
          throw Error(
            `Restoring this backup would exceed ${MAX_PROFILES} profiles.`,
          );
        const old = (await request(tx.objectStore("shared").get("content"))) as
          SharedContent | undefined;
        const shared = old
          ? (mergeMissing(old, backup.shared) as SharedContent)
          : backup.shared;
        shared.curriculum.worlds = shared.curriculum.worlds.map((w) =>
          synchronizeRegions({
            ...w,
            levels: w.levels.map((l, i) => ({ ...l, order: i + 1 })),
          }),
        );
        shared.curriculum = parseCurriculum(shared.curriculum);
        shared.revision = (old?.revision ?? 0) + 1;
        tx.objectStore("shared").put(shared, "content");
        for (const imported of backup.profiles) {
          const id = targetId ?? imported.id,
            previous = current.find((p) => p.id === id);
          const p = {
            ...imported,
            progress: previous?.progress.study
              ? { ...imported.progress, study: { ...previous.progress.study, ...imported.progress.study } }
              : imported.progress,
            id,
            revision: (previous?.revision ?? 0) + 1,
            savedAt: new Date().toISOString(),
          };
          tx.objectStore("profiles").put(p, id);
          for (const [key, file] of Object.entries(backup.files[imported.id]))
            tx.objectStore("files").put(file, [id, key]);
        }
        tx.objectStore("meta").put(
          { version: 1, restoredAt: new Date().toISOString() },
          "initialized",
        );
        if (!targetId && backup.community)
          await restoreCommunity(tx, backup.community);
      },
    );
    this.changed();
  }
}

/** Serializes autosaves and manual saves; revisions advance only after commit. */
export class ProfileSession {
  private tail: Promise<unknown> = Promise.resolve();
  constructor(
    public repository: Pick<
      ProfileRepository,
      "save" | "setOnboarding" | "files" | "load"
    > & { queueDraft?: (data: SaveData, navigation: ProfileNavigation) => () => void },
    public profile: Profile,
    public shared: SharedContent,
  ) {}
  setOnboarding(status: OnboardingState["status"]): Promise<void> {
    const op = this.tail
      .catch(() => {})
      .then(async () => {
        this.profile = await this.repository.setOnboarding(
          this.profile,
          status,
        );
      });
    this.tail = op;
    return op;
  }
  /** Exports the in-memory session even when storage is full or a tab is stale. */
  async backupDraft(
    data: SaveData,
    navigation: ProfileNavigation,
  ): Promise<ProfileBackup> {
    const profile = { ...this.profile, ...personalState(data), navigation };
    const files: Record<string, ResearchFile> = {};
    const store = this.repository.files(profile.id);
    for (const id of attachmentIds(profile)) {
      const file = await store.read(id);
      if (!file)
        throw Error(
          "A PDF attachment is missing. Reattach it before exporting.",
        );
      files[id] = file;
    }
    return {
      kind: "road-to-30-profiles",
      version: 1,
      exportedAt: new Date().toISOString(),
      shared: {
        ...this.shared,
        curriculum: data.curriculum,
        source: data.source,
        catalog: data.research.catalog,
      },
      profiles: [profile],
      files: { [profile.id]: files },
    };
  }
  save(data: SaveData, navigation: ProfileNavigation): Promise<string> {
    const start = this.repository.queueDraft?.(data, navigation);
    const op = this.tail
      .catch(() => {})
      .then(async () => {
        start?.();
        const saved = await this.repository.save(
          this.profile,
          this.shared,
          data,
          navigation,
        );
        // Never rebase an edit queued during a remote pull onto an unseen revision.
        // Leave the original revision in place so the server can reject stale writes.
        if ("pulled" in saved && saved.pulled && this.tail !== op)
          return this.profile.savedAt;
        this.profile = saved.profile;
        this.shared = saved.shared;
        return this.profile.savedAt;
      });
    this.tail = op;
    return op;
  }
}
