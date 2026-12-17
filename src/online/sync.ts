import { request, transaction } from "../storage";
import { supabase } from "./config";

export type Change = { path: string[]; value?: unknown; remove?: true };
const record = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

// Diff JSON values (undefined object properties have already been omitted).
// Arrays are atomic so ordering and removals cannot shift a later index.
export function changes(
  before: unknown,
  after: unknown,
  path: string[] = [],
  out: Change[] = [],
): Change[] {
  if (before === after) return out;
  if (record(before) && record(after) && path.length < 12) {
    for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (!Object.hasOwn(after, k))
        out.push({ path: [...path, k], remove: true });
      else
        changes(
          Object.hasOwn(before, k) ? before[k] : undefined,
          after[k],
          [...path, k],
          out,
        );
    }
  } else if (JSON.stringify(before) !== JSON.stringify(after))
    out.push({ path, value: after });
  return out;
}
export function patched<T>(original: T, edits: Change[]): T {
  const result = structuredClone(original);
  for (const edit of edits) {
    const path = edit.path;
    if (
      !path.length ||
      path.some((k) => ["__proto__", "prototype", "constructor"].includes(k))
    )
      throw Error("Invalid change.");
    let obj: unknown = result;
    for (const k of path.slice(0, -1)) {
      if (!record(obj) || !Object.hasOwn(obj, k)) throw Error("Invalid patch.");
      obj = obj[k];
    }
    const key = path[path.length - 1];
    if (!record(obj)) throw Error("Invalid patch.");
    if (edit.remove) delete obj[key];
    else obj[key] = edit.value;
  }
  return result;
}

const utf8 = new TextEncoder();
export async function sha(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", utf8.encode(text));
  return Array.from(new Uint8Array(digest), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}
export type Sealed = { iv: Uint8Array<ArrayBuffer>; bytes: ArrayBuffer };
export class PrivateCache {
  constructor(
    readonly uid: string,
    private key: CryptoKey,
  ) {}
  async seal(name: string, value: unknown): Promise<Sealed> {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const bytes = await crypto.subtle.encrypt(
      {
        name: "AES-GCM",
        iv,
        additionalData: utf8.encode(this.uid + "/" + name),
      },
      this.key,
      utf8.encode(JSON.stringify(value)),
    );
    return { iv, bytes };
  }
  async unseal<T>(name: string, value: Sealed): Promise<T> {
    const plain = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: value.iv,
        additionalData: utf8.encode(this.uid + "/" + name),
      },
      this.key,
      value.bytes,
    );
    return JSON.parse(new TextDecoder().decode(plain));
  }
  private async storage<T>(
    mode: IDBTransactionMode,
    work: (store: IDBObjectStore) => Promise<T>,
  ) {
    const open = indexedDB.open("road-to-30-private-cache", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("cache");
    const db = await request(open);
    try {
      return await transaction(db, ["cache"], mode, (tx) =>
        work(tx.objectStore("cache")),
      );
    } finally {
      db.close();
    }
  }
  async read<T>(name: string) {
    try {
      const data = await this.storage("readonly", (s) =>
        request(s.get([this.uid, name])),
      );
      if (data) return await this.unseal<T>(name, data);
    } catch {
      /* Corrupt or evicted snapshots always fall back to the authorized server. */
    }
  }
  async write(name: string, value: unknown) {
    try {
      const data = await this.seal(name, value);
      await this.storage("readwrite", (s) =>
        request(s.put(data, [this.uid, name])),
      );
    } catch {
      /* Optional cache failure must not invalidate an acknowledged cloud save. */
    }
  }
  async clear() {
    await this.storage("readwrite", (s) =>
      request(
        s.delete(IDBKeyRange.bound([this.uid, ""], [this.uid, "\uffff"])),
      ),
    );
  }
}
let activeCache: PrivateCache | undefined;
export const cacheFor = (uid: string) =>
  activeCache?.uid === uid ? activeCache : undefined;
export function forgetAccess() {
  activeCache = undefined;
}
type Row = { id: string; payload: string };
export async function authorizedCatalog(uid: string, active: () => boolean) {
  const access = await supabase.rpc("mq_sync_access", { p_owner: uid });
  if (access.error) throw access.error;
  const { packages, key } = access.data as {
    packages: Record<string, string>;
    key: string;
  };
  if (!packages || !key || !/^[a-f0-9]{64}$/.test(key))
    throw Error("The course catalog is not ready. Please retry shortly.");
  const cache = new PrivateCache(
    uid,
    await crypto.subtle.importKey(
      "raw",
      await crypto.subtle.digest("SHA-256", utf8.encode(key)),
      "AES-GCM",
      false,
      ["encrypt", "decrypt"],
    ),
  );
  const cached = await cache.read<Row[]>("packages");
  const matches = async (row: Row) =>
    typeof row.payload === "string" &&
    packages[row.id] === (await sha(row.payload));
  const rows = new Map<string, Row>();
  for (const row of cached ?? []) if (await matches(row)) rows.set(row.id, row);
  const missing = Object.keys(packages).filter((k) => !rows.has(k));
  if (missing.length) {
    const result = await supabase
      .from("mq_content")
      .select("id,payload")
      .in("id", missing);
    if (result.error) throw result.error;
    for (const row of result.data ?? [])
      if (await matches(row)) rows.set(row.id, row);
    if (missing.some((k) => !rows.has(k)))
      throw Error("The course catalog is not ready. Please retry shortly.");
  }
  const data = Array.from(rows.values());
  if (active()) {
    activeCache = cache;
    if (missing.length || cached?.length !== data.length)
      await cache.write("packages", data);
  }
  return { data, version: JSON.stringify(Object.entries(packages).sort()) };
}
