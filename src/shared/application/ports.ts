// Driven ports both apps need. Every persisted thing goes through a RecordStore, so
// where it is kept (this device, Google Sheets, memory) is decided in maxispot/bootstrap alone.

/** A flat collection of records with a string id: one sheet tab, one localStorage key. */
export interface RecordStore<T extends { readonly id: string }> {
  list(): Promise<T[]>;
  save(record: T): Promise<void>;
  saveMany(records: T[]): Promise<void>;
  remove(id: string): Promise<void>;
  /** One write for many removals (a whole ticket's lines). */
  removeMany(ids: readonly string[]): Promise<void>;
}

/** A store that can be used offline: changes wait on the device until they can be sent. */
export interface SyncedStore {
  /** Changes on this device that were not sent yet. */
  waiting(): number;
  /** Sends them and brings the copy up to date; what cannot be sent now stays waiting. */
  sync(): Promise<void>;
}

export interface IdGenerator {
  next(): string;
}
