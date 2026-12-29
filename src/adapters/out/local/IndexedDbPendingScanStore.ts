import type { PendingScanStore } from '../../../application/ports/out';
import type { PendingScan } from '../../../domain/pendingScan';

const DB = 'expenspot-pending-scans';
const STORE = 'scans';

interface Row {
  scan: PendingScan;
  image: Blob;
}

const open = (): Promise<IDBDatabase> =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error ?? req.error);
    });
  } finally {
    db.close();
  }
};

/**
 * Ticket photos waiting to be read, in this browser's IndexedDB. They never leave
 * the device and are not synced to Google Sheets.
 */
export class IndexedDbPendingScanStore implements PendingScanStore {
  async list(): Promise<PendingScan[]> {
    const rows = await run<Row[]>('readonly', (s) => s.getAll());
    return rows.map((r) => r.scan);
  }

  async add(scan: PendingScan, image: Blob): Promise<void> {
    // Ask the browser not to clear this storage under pressure; it may still refuse.
    void navigator.storage?.persist?.().catch(() => undefined);
    await run('readwrite', (s) => s.put({ scan, image } satisfies Row, scan.id));
  }

  async image(id: string): Promise<Blob | undefined> {
    const row = await run<Row | undefined>('readonly', (s) => s.get(id));
    return row?.image;
  }

  async remove(id: string): Promise<void> {
    await run('readwrite', (s) => s.delete(id));
  }

  async clear(): Promise<void> {
    await run('readwrite', (s) => s.clear());
  }
}

export const clearPendingScansOnDevice = () => new IndexedDbPendingScanStore().clear();
