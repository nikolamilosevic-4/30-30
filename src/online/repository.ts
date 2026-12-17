import { gzipSync, gunzipSync, strFromU8, strToU8 } from "fflate";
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

import { cacheFor, changes, patched, sha, type Sealed } from "./sync";
const conflict =
  "Another device has newer progress. Your pending save is preserved on this device. Export this session before loading the cloud version.";
type Pending = {
  profile: Profile;
  shared?: SharedContent;
  operation: string;
  base?: string | null;
  lineage?: string[];
};
type Snapshot = { document: CloudDocument; operation: string };
type CloudDocument = Profile & {
  privateContent?: SharedContent;
  privateContentJson?: string;
};
function privateContent(document: CloudDocument | null | undefined) {
  if (!document?.privateContentJson) return document?.privateContent;
  const raw = JSON.parse(document.privateContentJson);
  if (raw.encoding !== "gzip-base64") return raw as SharedContent;
  const bytes = Uint8Array.from(atob(raw.payload), (c) => c.charCodeAt(0));
  return JSON.parse(strFromU8(gunzipSync(bytes))) as SharedContent;
}

// Compress only the optional custom catalog. Task flags stay queryable and the
// server keeps its existing document limit. Older plain JSON is still accepted.
function encodePrivateContent(shared: SharedContent) {
  const bytes = gzipSync(strToU8(JSON.stringify(shared)), {
    level: 6,
    mtime: 0,
  });
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return JSON.stringify({ encoding: "gzip-base64", payload: btoa(binary) });
}
const courseSource = structuredClone(seed);
export const cloudContent = (): SharedContent => ({
  curriculum: seed,
  source: courseSource,
  catalog: initialResearch().catalog,
  revision: 0,
});
function isCustom(shared: SharedContent) {
  const canonical = cloudContent();
  return (
    (shared.curriculum !== canonical.curriculum &&
      JSON.stringify(shared.curriculum) !==
        JSON.stringify(canonical.curriculum)) ||
    (shared.catalog !== canonical.catalog &&
      JSON.stringify(shared.catalog) !== JSON.stringify(canonical.catalog))
  );
}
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
  private constructor(
    readonly uid: string,
    private db: IDBDatabase,
  ) {
    this.draftKey = [uid, this.slot];
    this.cache = cacheFor(uid);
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
  private snapshot?: Snapshot;
  private baseline?: string;
  private pull?: Promise<CloudDocument | null>;
  private initialized = false;
  private ticket?: string;
  private readonly slot = crypto.randomUUID();
  private draftKey: IDBValidKey;
  private readonly cache: ReturnType<typeof cacheFor>;
  private readonly uploaded = new Set<string>();
  private inFlight?: string;
  // Network commits are serialized, but a later edit must survive a stalled request.
  // Keep the newest waiting state next to the in-flight operation, under the same CAS.
  private waiting?: { data: SaveData; navigation: ProfileNavigation };
  private staging?: Pending;
  private buffered = Promise.resolve();
  queueDraft(data: SaveData, navigation: ProfileNavigation) {
    const item = { data, navigation };
    this.waiting = item;
    if (this.staging) this.bufferLatest(this.staging);
    return () => {
      if (this.waiting === item) this.waiting = undefined;
    };
  }
  private bufferLatest(current: Pending) {
    const item = this.waiting;
    if (!item) return;
    const key = this.draftKey;
    this.buffered = this.buffered
      .catch(() => {})
      .then(async () => {
        if (item !== this.waiting || current !== this.staging) return;
        const { data, navigation } = item;
        const shared = {
          curriculum: data.curriculum,
          source: data.source,
          catalog: data.research.catalog,
          revision: current.shared?.revision ?? 0,
        };
        const next: Pending = {
          profile: { ...current.profile, ...personalState(data), navigation },
          operation: crypto.randomUUID(),
          base: current.base,
          lineage: [...(current.lineage ?? []), current.operation],
          shared: isCustom(shared) ? shared : undefined,
        };
        const entry = this.cache
          ? { sealed: await this.cache.seal("next/" + current.operation, next) }
          : { next };
        await transaction(this.db, ["drafts"], "readwrite", async (tx) => {
          const store = tx.objectStore("drafts");
          const row = await request(store.get(key));
          if (row?.operation === current.operation)
            store.put({ ...row, waiting: entry }, key);
        });
      });
    // The corresponding normal save still runs and surfaces storage failures.
    void this.buffered.catch(() => {});
  }
  private async draft() {
    const pair = await transaction(
      this.db,
      ["drafts"],
      "readonly",
      async (tx) => {
        const s = tx.objectStore("drafts");
        if (this.ticket)
          return {
            key: this.draftKey,
            row: await request(s.get(this.draftKey)),
          };
        if (this.initialized) return;
        const legacy = await request(s.get(this.uid));
        if (legacy) return { key: this.uid, row: legacy };
        const found = await request(
          s.openCursor(IDBKeyRange.bound([this.uid, ""], [this.uid, "\uffff"])),
        );
        if (found) return { key: found.key, row: found.value };
      },
    );
    this.initialized = true;
    if (!pair?.row) return;
    const { row, key } = pair;
    if (this.ticket && this.ticket !== row.operation) throw Error(conflict);
    const value: Pending = row.encrypted
      ? await this.cache?.unseal<Pending>(
          "draft/" + row.operation,
          row.encrypted,
        )
      : row;
    if (!value) throw Error("Sign in again to recover this pending save.");
    const recovering = !this.ticket;
    this.draftKey = key;
    this.ticket = value.operation;
    if (recovering && row.waiting) {
      const next: Pending = row.waiting.sealed
        ? await this.cache?.unseal<Pending>(
            "next/" + value.operation,
            row.waiting.sealed,
          )
        : row.waiting.next;
      if (!next) throw Error("Sign in again to recover this pending save.");
      await this.stage(next);
      return next;
    }
    return value;
  }
  async pending() {
    return this.draft();
  }
  private async stage(value: Pending) {
    const row = this.cache
      ? {
          operation: value.operation,
          encrypted: await this.cache.seal("draft/" + value.operation, value),
        }
      : value;
    await transaction(this.db, ["drafts"], "readwrite", async (tx) => {
      const s = tx.objectStore("drafts");
      const old = await request(s.get(this.draftKey));
      if (old?.operation !== this.ticket) throw Error(conflict);
      s.put(row, this.draftKey);
    });
    this.ticket = value.operation;
    this.staging = value;
    this.bufferLatest(value);
  }
  private async release(operation: string, force = false) {
    await this.buffered;
    const retain = !!this.waiting && !force;
    this.staging = undefined;
    if (retain) return;
    await transaction(this.db, ["drafts"], "readwrite", async (tx) => {
      const s = tx.objectStore("drafts");
      if ((await request(s.get(this.draftKey)))?.operation === operation)
        s.delete(this.draftKey);
    });
    this.ticket = undefined;
    this.draftKey = [this.uid, this.slot];
  }
  private async remember(document: CloudDocument, operation: string) {
    if (document.id !== this.uid) throw Error("Sign in again.");
    const normalized = validateProfile(
      document,
      privateContent(document) ?? cloudContent(),
    );
    this.baseline = JSON.stringify(normalized);
    this.snapshot = { document: structuredClone(document), operation };
    await this.cache?.write("profile", this.snapshot);
  }
  async cloud() {
    if (!this.pull)
      this.pull = this.pullLatest().finally(() => {
        this.pull = undefined;
      });
    return this.pull;
  }
  private async pullLatest(): Promise<CloudDocument | null> {
    const prior =
      this.snapshot ?? (await this.cache?.read<Snapshot>("profile"));
    const custom = prior?.document.privateContentJson;
    const { data, error } = await supabase.rpc("mq_pull", {
      p_owner: this.uid,
      p_revision: prior?.document.revision ?? 0,
      p_base: prior?.operation ?? null,
      p_custom: custom ? await sha(custom) : null,
    });
    check(error);
    if (!data) {
      this.snapshot = undefined;
      this.baseline = undefined;
      return null;
    }
    if (
      this.snapshot &&
      prior !== this.snapshot &&
      this.snapshot.document.revision > data.revision
    )
      return structuredClone(this.snapshot.document);
    if (
      prior &&
      prior.operation === data.operation &&
      prior.document.revision === data.revision
    ) {
      if (!this.snapshot) await this.remember(prior.document, prior.operation);
      return structuredClone(prior.document);
    }
    const doc: CloudDocument =
      data.document ??
      (prior && data.changes && prior.document.revision + 1 === data.revision
        ? {
            ...patched(prior.document, data.changes),
            revision: data.revision,
            savedAt: data.savedAt,
          }
        : null);
    if (
      !doc ||
      doc.revision !== data.revision ||
      !data.operation ||
      (data.reuseCustom && !custom)
    )
      throw Error(conflict);
    if (data.reuseCustom) doc.privateContentJson = custom;
    await this.remember(doc, data.operation);
    return doc;
  }
  async load() {
    const remote = await this.cloud(),
      pending = await this.pending();
    const stored = pending
      ? (pending.shared ?? cloudContent())
      : (privateContent(remote) ?? cloudContent());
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
  private summaries = new Map<string, PlayerSummary>();
  private lobbyRequest?: Promise<PlayerSummary[]>;
  private playersLoaded = false;
  private sorted() {
    return [...this.summaries.values()].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }
  async players(refresh = false): Promise<PlayerSummary[]> {
    if (this.lobbyRequest) return this.lobbyRequest;
    if (this.playersLoaded && !refresh) return this.sorted();
    this.lobbyRequest = this.updatePlayers().finally(() => {
      this.lobbyRequest = undefined;
    });
    return this.lobbyRequest;
  }
  private async updatePlayers() {
    const known = Object.fromEntries(
      this.sorted().map((p) => [p.id, p.updatedAt]),
    );
    const { data, error } = await supabase.rpc("mq_lobby_changes", {
      p_known: known,
    });
    check(error);
    for (const id of data.removed)
      if (this.summaries.get(id)?.updatedAt === known[id])
        this.summaries.delete(id);
    for (const p of data.changed)
      if (this.summaries.get(p.id)?.updatedAt === known[p.id])
        this.summaries.set(p.id, p);
    this.playersLoaded = true;
    return this.sorted();
  }
  subscribe(
    listener: (online?: boolean) => void,
    players?: (items: PlayerSummary[]) => void,
  ) {
    const channel = supabase.channel("profile-" + crypto.randomUUID()).on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "mq_profile_signal",
        filter: "user_id=eq." + this.uid,
      },
      (event) => {
        const row = event.new as { operation?: string; revision?: number };
        if (
          row.operation &&
          (row.operation === this.inFlight ||
            row.operation === this.snapshot?.operation)
        )
          return;
        if (event.eventType === "DELETE" && event.old.user_id !== this.uid)
          return;
        listener();
      },
    );
    if (players)
      channel.on(
        "postgres_changes",
        { event: "*", schema: "public", table: "mq_player_summaries" },
        (event) => {
          if (event.eventType === "DELETE")
            this.summaries.delete(event.old.user_id);
          else this.summaries.set(event.new.user_id, event.new.summary);
          players(this.sorted());
        },
      );
    // Close the initial snapshot/subscription race and repair missed events after reconnect.
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") listener();
    });
    const online = () => listener(true);
    window.addEventListener("online", online);
    return () => {
      void supabase.removeChannel(channel);
      window.removeEventListener("online", online);
    };
  }
  private async commit(
    profile: Profile,
    shared: SharedContent,
    replace = false,
  ) {
    const pending = await this.pending();
    const previous =
      pending?.operation === this.snapshot?.operation &&
      profile.revision === this.snapshot?.document.revision
        ? undefined
        : pending;
    const customized = isCustom(shared);
    const encoded = customized ? encodePrivateContent(shared) : undefined;
    const same =
      previous &&
      JSON.stringify(previous.profile) === JSON.stringify(profile) &&
      ((!previous.shared && !customized) ||
        JSON.stringify(previous.shared) === JSON.stringify(shared));
    const operation = same ? previous.operation : crypto.randomUUID();
    let revision = profile.revision;
    const baseMatches = this.snapshot?.document.revision === revision;
    const base =
      replace || previous?.base === undefined
        ? baseMatches
          ? this.snapshot?.operation
          : null
        : previous.base;
    const lineage =
      previous && !replace
        ? [...(previous.lineage ?? []), ...(same ? [] : [previous.operation])]
        : [];
    const draft: Pending = {
      profile,
      shared: customized ? shared : undefined,
      operation,
      base: base ?? null,
      lineage,
    };
    await this.stage(draft);
    for (const id of fileIds(profile)) {
      if (
        this.uploaded.has(id) ||
        (this.snapshot && fileIds(this.snapshot.document).includes(id))
      )
        continue;
      const file = await this.files(this.uid).read(id);
      if (!file)
        throw Error("A PDF attachment is missing. Reattach it before saving.");
      await this.uploadFile(id, file);
    }
    // A previous response may have been lost. Advance the base only if it was our
    // own operation, never when a different tab or device has advanced it.
    if (previous && !replace) await this.cloud();
    const snap = this.snapshot;
    if (
      snap?.operation === operation &&
      snap.document.revision === revision + 1
    ) {
      await this.release(operation);
      return { profile: validateProfile(snap.document, shared), shared };
    }
    let expected = base ?? null;
    if (
      snap &&
      snap.document.revision === revision + 1 &&
      lineage.includes(snap.operation)
    ) {
      revision = snap.document.revision;
      expected = snap.operation;
      draft.base = expected;
      draft.profile = { ...profile, revision };
      draft.lineage = [];
      await this.stage(draft);
    }
    if (
      revision > 0 &&
      (!expected ||
        expected !== snap?.operation ||
        revision !== snap.document.revision)
    )
      throw Error(conflict);
    const document: CloudDocument = JSON.parse(
      JSON.stringify({ ...profile, revision, privateContentJson: encoded }),
    );
    let patch: ReturnType<typeof changes> | null = null;
    if (snap && revision > 0 && !replace) {
      patch = changes(snap.document, document).filter(
        (c) => !["id", "revision", "savedAt", "createdAt"].includes(c.path[0]),
      );
      if (!patch.length) {
        // A reverted offline edit must still check the remote revision.
        const current = await this.cloud();
        if (!current || this.snapshot?.operation !== expected)
          throw Error(conflict);
        await this.release(operation);
        return { profile: validateProfile(current, shared), shared };
      }
      if (patch.length > 512) patch = null;
    }
    this.inFlight = operation;
    try {
      const { data, error } = await supabase.rpc("mq_save_delta", {
        p_owner: this.uid,
        p_expected_revision: revision,
        p_base: expected,
        p_operation: operation,
        p_changes: patch,
        p_document: patch ? null : document,
      });
      if (error)
        throw Error(
          error.code === "40001"
            ? conflict
            : "Not synchronized: " +
                error.message +
                ". Your pending save remains on this device.",
        );
      if (
        data?.operation !== operation ||
        data.revision !== revision + 1 ||
        !data.savedAt ||
        !data.createdAt
      )
        throw Error(conflict);
      const ack = {
        ...document,
        revision: data.revision,
        savedAt: data.savedAt,
        createdAt: data.createdAt,
      };
      await this.remember(ack, operation);
      await this.release(operation);
      return { profile: validateProfile(ack, shared), shared };
    } finally {
      this.inFlight = undefined;
    }
  }
  async save(
    p: Profile,
    shared: SharedContent,
    data: SaveData,
    navigation: ProfileNavigation,
  ) {
    const customBefore = this.snapshot?.document.privateContentJson;
    const next = { ...p, ...personalState(data), navigation };
    const nextShared = {
      ...shared,
      curriculum: data.curriculum,
      source: data.source,
      catalog: data.research.catalog,
    };
    if (
      !(await this.pending()) &&
      JSON.stringify(next) === this.baseline &&
      JSON.stringify(nextShared) === JSON.stringify(shared) &&
      p.revision > 0
    ) {
      const current = await this.cloud();
      if (!current)
        throw Error(
          "Cloud profile is unavailable. Export this session before reloading.",
        );
      return {
        pulled: true,
        profile: validateProfile(
          current,
          privateContent(current) ?? cloudContent(),
        ),
        shared:
          customBefore === current.privateContentJson
            ? shared
            : (privateContent(current) ?? cloudContent()),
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
        const cached: ResearchFile | Sealed | undefined = await transaction(
          this.db,
          ["files"],
          "readonly",
          (tx) => request(tx.objectStore("files").get([this.uid, id])),
        );
        if (cached && "data" in cached) return cached;
        if (cached && this.cache)
          return this.cache.unseal<ResearchFile>("file/" + id, cached);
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
        await this.cacheFile(id, file);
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
          await this.cacheFile(id, file);
          await this.uploadFile(id, file);
        }
      },
    };
  }
  private async cacheFile(id: string, file: ResearchFile) {
    const row = this.cache ? await this.cache.seal("file/" + id, file) : file;
    await transaction(this.db, ["files"], "readwrite", async (tx) => {
      tx.objectStore("files").put(row, [this.uid, id]);
    });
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
    if (meta) {
      this.uploaded.add(id);
      return;
    }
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
    this.uploaded.add(id);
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
      progress: current?.progress.study
        ? {
            ...source.progress,
            study: { ...current.progress.study, ...source.progress.study },
          }
        : source.progress,
      // Importing another owner's backup cannot grant public-display consent.
      publicSummaryConsent: current?.publicSummaryConsent === true,
      id: this.uid,
      revision: current?.revision ?? 0,
    };
    await this.commit(profile, backup.shared, true);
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
    this.snapshot = undefined;
    this.baseline = undefined;
    this.ticket = undefined;
    this.uploaded.clear();
    await this.cache?.clear();
    await transaction(this.db, ["drafts", "files"], "readwrite", async (tx) => {
      tx.objectStore("drafts").delete(this.uid);
      tx.objectStore("drafts").delete(
        IDBKeyRange.bound([this.uid, ""], [this.uid, "\uffff"]),
      );
      tx.objectStore("files").delete(
        IDBKeyRange.bound([this.uid, ""], [this.uid, "\uffff"]),
      );
    });
  }
  async discardPending() {
    const current = await this.pending();
    if (current) await this.release(current.operation, true);
    this.initialized = false;
  }
  async clearCache() {
    await this.cache?.clear();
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
  private rows = new Map<string, CommunityPost>();
  private before: number | null = null;
  private cursor: number | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private view?: Promise<{
    posts: CommunityPost[];
    seen: number;
    unread: number;
    more: boolean;
  }>;
  private viewKey = "";
  private dirty = 0;
  board(open: boolean, reader: string, older = false) {
    const key = [open, reader, older, this.dirty].join("/");
    if (this.view && this.viewKey === key) return this.view;
    const job = this.queue
      .catch(() => {})
      .then(async () => {
        const { data, error } = await supabase.rpc("mq_board", {
          p_open: open,
          p_reader: reader === this.repo.uid,
          p_since: this.cursor,
          p_before: older ? this.before : null,
        });
        check(error);
        if (open) {
          const players = await this.repo.players();
          for (const r of data.items) {
            const author = players.find((p) => p.id === r.author_id);
            const post = postSchema.parse({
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
            this.rows.set(post.id, post);
          }
          if ("before" in data) this.before = data.before;
          this.cursor = data.cursor;
        }
        return {
          posts: open
            ? [...this.rows.values()].sort((a, b) => b.sequence - a.sequence)
            : [],
          seen: Number(data.seen),
          unread: Number(data.unread),
          more: !!this.before,
        };
      })
      .finally(() => {
        if (this.view === job) this.view = undefined;
      });
    this.viewKey = key;
    this.queue = this.view = job;
    return job;
  }
  async list() {
    return (await this.board(true, this.repo.uid)).posts;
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
      this.dirty++;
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
        this.dirty++;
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
        (event) => {
          const row = event.new as { change_id?: number };
          if (
            row.change_id &&
            this.cursor !== null &&
            row.change_id <= this.cursor
          )
            return;
          this.dirty++;
          listener();
        },
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") listener();
      });
    return () => {
      void supabase.removeChannel(ch);
    };
  }
}
