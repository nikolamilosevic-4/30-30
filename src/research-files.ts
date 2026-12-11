import type { SaveData } from "./domain";
import { createContext } from "react";

export interface ResearchFile {
  name: string;
  data: string;
}
export interface FileStore {
  read(id: string): Promise<ResearchFile | undefined>;
  write(files: Record<string, ResearchFile>): Promise<void>;
}
function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("mindquest-research-files", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("files");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export const fileStore: FileStore = {
  async read(id) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("files", "readonly"),
        r = tx.objectStore("files").get(id);
      r.onsuccess = () => resolve(r.result as ResearchFile | undefined);
      r.onerror = () => reject(r.error);
      tx.oncomplete = () => db.close();
    });
  },
  async write(files) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction("files", "readwrite");
      for (const [id, file] of Object.entries(files))
        tx.objectStore("files").put(file, id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onabort = tx.onerror = () => {
        db.close();
        reject(tx.error ?? Error("PDF storage failed"));
      };
    });
  },
};
export async function attachPDF(file: File, store = fileStore) {
  if (file.size > 25 * 1024 * 1024)
    throw Error("Choose a PDF smaller than 25 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-")
    throw Error("This file is not a PDF.");
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.slice(i, i + 8192));
  const id = crypto.randomUUID();
  await store.write({ [id]: { name: file.name, data: btoa(binary) } });
  return id;
}
export const ResearchFilesContext = createContext<FileStore>(fileStore);
export async function downloadPDF(id: string, store = fileStore) {
  const file = await store.read(id);
  if (!file)
    throw Error(
      "PDF is missing on this device. Restore a full backup containing the attachment.",
    );
  const bytes = Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0)),
    url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function fullBackup(
  save: SaveData,
  store = fileStore,
): Promise<SaveData> {
  const files: Record<string, ResearchFile> = {};
  for (const id of new Set(
    Object.values(save.research.records).flatMap((r) => r.attachmentIds),
  )) {
    const f = await store.read(id);
    if (!f)
      throw Error(
        "A saved PDF is missing. Reattach it or remove its attachment before exporting a complete backup.",
      );
    files[id] = f;
  }
  return { ...save, researchFiles: files };
}
export async function restoreFiles(
  save: SaveData,
  store = fileStore,
): Promise<SaveData> {
  // Validate every referenced file before changing the current study save.
  const files = save.researchFiles ?? {};
  for (const id of new Set(
    Object.values(save.research.records).flatMap((r) => r.attachmentIds),
  )) {
    if (!files[id] && !(await store.read(id)))
      throw Error("Backup is missing a research PDF attachment.");
  }
  if (Object.keys(files).length) await store.write(files);
  return { ...save, researchFiles: undefined };
}
