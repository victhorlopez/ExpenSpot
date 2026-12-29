import { InMemoryRecordStore } from '../memory/InMemoryRecordStore';

/** Browser-only persistence of one record collection under one key; used until the Google Sheets adapter exists. */
export class LocalStorageRecordStore<T extends { readonly id: string }> extends InMemoryRecordStore<T> {
  constructor(private readonly key: string) {
    super(LocalStorageRecordStore.load<T>(key));
  }

  private static load<T>(key: string): T[] {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }

  protected override persist(): void {
    localStorage.setItem(this.key, JSON.stringify([...this.items.values()]));
  }
}
