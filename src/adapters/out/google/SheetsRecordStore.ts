import { InMemoryRecordStore } from '../memory/InMemoryRecordStore';
import { fromRows, toRows, type Cell } from './rows';

/** The part of SheetsClient this store needs; lets tests use a fake. */
export interface TabWriter {
  writeTab(tab: string, rows: Cell[][]): Promise<void>;
}

/**
 * One record collection kept in one sheet tab. Reads come from memory (loaded
 * once at sign-in); every save rewrites the tab, so the sheet always matches the app.
 */
export class SheetsRecordStore<T extends { readonly id: string }> extends InMemoryRecordStore<T> {
  private headers: string[];
  private writing: Promise<void> = Promise.resolve();

  constructor(
    private readonly sheets: TabWriter,
    private readonly tab: string,
    rows: readonly (readonly Cell[])[],
  ) {
    const { headers, records } = fromRows<T>(rows);
    super(records);
    this.headers = headers;
  }

  override async save(record: T): Promise<void> {
    await super.save(record);
    await this.flush();
  }

  override async saveMany(records: T[]): Promise<void> {
    await super.saveMany(records);
    await this.flush();
  }

  override async remove(id: string): Promise<void> {
    await super.remove(id);
    await this.flush();
  }

  /** Writes are queued so two quick saves never overlap and the last one wins. */
  private flush(): Promise<void> {
    const rows = toRows([...this.items.values()], this.headers);
    this.headers = rows[0] as string[];
    const next = this.writing.catch(() => {}).then(() => this.sheets.writeTab(this.tab, rows));
    this.writing = next;
    return next;
  }
}
