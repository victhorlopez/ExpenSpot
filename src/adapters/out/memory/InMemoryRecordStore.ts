import type { RecordStore } from '../../../application/ports/out';

export class InMemoryRecordStore<T extends { readonly id: string }> implements RecordStore<T> {
  protected items = new Map<string, T>();

  constructor(initial: readonly T[] = []) {
    for (const r of initial) this.items.set(r.id, r);
  }

  async list(): Promise<T[]> {
    return [...this.items.values()];
  }

  async save(record: T): Promise<void> {
    this.items.set(record.id, record);
    this.persist();
  }

  async saveMany(records: T[]): Promise<void> {
    for (const r of records) this.items.set(r.id, r);
    this.persist();
  }

  async remove(id: string): Promise<void> {
    this.items.delete(id);
    this.persist();
  }

  async removeMany(ids: readonly string[]): Promise<void> {
    for (const id of ids) this.items.delete(id);
    this.persist();
  }

  /** Hook for subclasses that persist the map somewhere. */
  protected persist(): void {}
}
