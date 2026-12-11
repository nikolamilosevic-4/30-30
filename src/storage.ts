export const request = <T>(r: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });

/** Resolve only after the durable transaction commits, not after a put request. */
export function transaction<T>(
  db: IDBDatabase,
  stores: string[],
  mode: IDBTransactionMode,
  work: (tx: IDBTransaction) => Promise<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(stores, mode, { durability: "strict" });
    let value: T, failure: unknown;
    tx.oncomplete = () => resolve(value);
    tx.onabort = tx.onerror = () =>
      reject(failure ?? tx.error ?? Error("Storage transaction failed."));
    work(tx)
      .then((v) => {
        value = v;
      })
      .catch((e) => {
        failure = e;
        try {
          tx.abort();
        } catch {
          reject(e);
        }
      });
  });
}
