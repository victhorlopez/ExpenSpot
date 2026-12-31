import type { RecordStore, SyncedStore } from '../../../application/ports/out';

interface Copy<T> {
  readonly records: T[];
  /** Ids saved or removed here and not sent yet. */
  readonly waiting: string[];
}

type KeyValue = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const read = <T>(storage: KeyValue, key: string): Copy<T> | undefined => {
  try {
    return (JSON.parse(storage.getItem(key) ?? 'null') as Copy<T> | null) ?? undefined;
  } catch {
    return undefined;
  }
};

export const hasDeviceCopy = (key: string, storage: KeyValue = localStorage): boolean => !!read(storage, key);

/** Removes a copy, unless it holds changes that were never sent. */
export const forgetDeviceCopy = (key: string, storage: KeyValue = localStorage): void => {
  if (!read(storage, key)?.waiting.length) storage.removeItem(key);
};

/**
 * A store with a copy on the device, to go on without a connection or after the
 * Google sign-in expires. Changes are saved here first and then sent; one that
 * cannot be sent waits, and wins over the spreadsheet when it is. Without a
 * remote store (not signed in) everything waits.
 */
export class DeviceCopyStore<T extends { readonly id: string }> implements RecordStore<T>, SyncedStore {
  private syncing: Promise<void> | undefined;

  constructor(
    private readonly key: string,
    private readonly remote?: RecordStore<T>,
    private readonly storage: KeyValue = localStorage,
  ) {}

  waiting(): number {
    return this.copy().waiting.length;
  }

  async list(): Promise<T[]> {
    if (!this.remote) return this.copy().records;
    const remote = await this.remote.list();
    const { records, waiting } = this.copy();
    const isWaiting = new Set(waiting);
    const merged = [...remote.filter((r) => !isWaiting.has(r.id)), ...records.filter((r) => isWaiting.has(r.id))];
    this.write({ records: merged, waiting });
    return merged;
  }

  async save(record: T): Promise<void> {
    await this.saveMany([record]);
  }

  async saveMany(records: T[]): Promise<void> {
    await this.change(records.map((r) => r.id), records);
  }

  async remove(id: string): Promise<void> {
    await this.change([id], []);
  }

  async removeMany(ids: readonly string[]): Promise<void> {
    await this.change(ids, []);
  }

  /** One at a time, so that a change is never sent twice or out of order. */
  sync(): Promise<void> {
    return (this.syncing ??= this.send().finally(() => (this.syncing = undefined)));
  }

  private async change(ids: readonly string[], records: readonly T[]): Promise<void> {
    if (this.remote) await this.list(); // so the copy is complete
    const copy = this.copy();
    const changed = new Set(ids);
    this.write({
      records: [...copy.records.filter((r) => !changed.has(r.id)), ...records],
      waiting: [...new Set([...copy.waiting, ...ids])],
    });
    await this.syncing;
    await this.sync();
  }

  /** All in one go: an import can be thousands of records. */
  private async send(): Promise<void> {
    if (!this.remote) return;
    await this.list();
    const { records, waiting } = this.copy();
    if (!waiting.length) return;
    const sent = new Map(records.map((r) => [r.id, JSON.stringify(r)]));
    const isWaiting = new Set(waiting);
    const saved = records.filter((r) => isWaiting.has(r.id));
    const removed = waiting.filter((id) => !sent.has(id));
    try {
      if (saved.length) await this.remote.saveMany(saved);
      if (removed.length) await this.remote.removeMany(removed);
    } catch {
      return; // no connection or sign-in: they stay waiting, and the page says so
    }
    // Those changed again meanwhile still have to be sent.
    const now = this.copy();
    const current = new Map(now.records.map((r) => [r.id, JSON.stringify(r)]));
    this.write({ ...now, waiting: now.waiting.filter((id) => !isWaiting.has(id) || current.get(id) !== sent.get(id)) });
  }

  private copy(): Copy<T> {
    return read<T>(this.storage, this.key) ?? { records: [], waiting: [] };
  }

  private write(copy: Copy<T>): void {
    this.storage.setItem(this.key, JSON.stringify(copy));
  }
}
