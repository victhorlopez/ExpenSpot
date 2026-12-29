import { InMemoryRecordStore } from '../memory/InMemoryRecordStore';
import { fromRows, toRows, type Cell } from './rows';

/** The part of SheetsClient this store needs; lets tests use a fake. */
export interface TabWriter {
  /** Replaces the whole tab. */
  writeTab(tab: string, rows: Cell[][]): Promise<void>;
  /** Adds rows after the last one; resolves with the sheet row number of the first. */
  appendRows(tab: string, rows: Cell[][]): Promise<number>;
  /** Overwrites single rows in place (row numbers count the header as 1). */
  updateRows(tab: string, updates: { row: number; values: Cell[] }[]): Promise<void>;
}

/**
 * One record collection kept in one sheet tab. Reads come from memory (loaded
 * once at sign-in). Writes touch only what changed: new records are appended,
 * edited ones are rewritten in their own row, unchanged ones are skipped. The
 * whole tab is rewritten only when a column is added, after a removal, or to
 * recover from a failed write, so saving stays fast however much data there is.
 */
export class SheetsRecordStore<T extends { readonly id: string }> extends InMemoryRecordStore<T> {
  private headers: string[];
  /** Sheet row of each record, and the row as last written (to skip unchanged ones). */
  private readonly rowOf = new Map<string, number>();
  private readonly written = new Map<string, string>();
  private writing: Promise<void> = Promise.resolve();
  /** Set when a write failed: the sheet may differ from memory, so rewrite it all next time. */
  private dirty = false;

  constructor(
    private readonly sheets: TabWriter,
    private readonly tab: string,
    rows: readonly (readonly Cell[])[],
  ) {
    const { headers, records } = fromRows<T>(rows);
    super(records);
    this.headers = headers;
    const idCol = headers.indexOf('id');
    rows.forEach((row, i) => {
      if (i === 0 || idCol < 0 || row[idCol] === undefined || row[idCol] === '') return;
      const id = String(row[idCol]);
      this.rowOf.set(id, i + 1);
      // The API leaves out empty cells at the end of a row; pad so it compares with toRows().
      this.written.set(id, JSON.stringify(headers.map((_, j) => row[j] ?? '')));
    });
    // Duplicate ids, or rows the loader could not map back, make row numbers unreliable.
    if (this.rowOf.size !== this.items.size) this.dirty = true;
  }

  override async save(record: T): Promise<void> {
    await super.save(record);
    await this.enqueue(() => this.writeChanged([record.id]));
  }

  override async saveMany(records: T[]): Promise<void> {
    await super.saveMany(records);
    await this.enqueue(() => this.writeChanged(records.map((r) => r.id)));
  }

  override async remove(id: string): Promise<void> {
    await super.remove(id);
    await this.enqueue(() => this.rewriteAll());
  }

  override async removeMany(ids: readonly string[]): Promise<void> {
    await super.removeMany(ids);
    await this.enqueue(() => this.rewriteAll());
  }

  /** Writes run one after another, each from the state of memory when it starts. */
  private enqueue(task: () => Promise<void>): Promise<void> {
    const next = this.writing
      .catch(() => {})
      .then(task)
      .catch((e) => {
        this.dirty = true;
        throw e;
      });
    this.writing = next;
    return next;
  }

  private async writeChanged(ids: readonly string[]): Promise<void> {
    if (this.dirty) return this.rewriteAll();
    const records = [...new Set(ids)].map((id) => this.items.get(id)).filter((r): r is T => !!r);
    if (!records.length) return;
    const [headerRow, ...rows] = toRows(records, this.headers);
    if (headerRow.length !== this.headers.length) return this.rewriteAll(); // a new column

    const updates: { id: string; row: number; values: Cell[] }[] = [];
    const fresh: { id: string; values: Cell[] }[] = [];
    records.forEach((r, i) => {
      const values = rows[i];
      const json = JSON.stringify(values);
      if (this.written.get(r.id) === json) return;
      const row = this.rowOf.get(r.id);
      if (row) updates.push({ id: r.id, row, values });
      else fresh.push({ id: r.id, values });
    });

    if (updates.length) {
      await this.sheets.updateRows(this.tab, updates.map(({ row, values }) => ({ row, values })));
      for (const u of updates) this.written.set(u.id, JSON.stringify(u.values));
    }
    if (fresh.length) {
      const first = await this.sheets.appendRows(this.tab, fresh.map((f) => f.values));
      fresh.forEach((f, i) => {
        this.rowOf.set(f.id, first + i);
        this.written.set(f.id, JSON.stringify(f.values));
      });
    }
  }

  private async rewriteAll(): Promise<void> {
    const records = [...this.items.values()];
    const rows = toRows(records, this.headers);
    await this.sheets.writeTab(this.tab, rows);
    this.headers = rows[0] as string[];
    this.rowOf.clear();
    this.written.clear();
    records.forEach((r, i) => {
      this.rowOf.set(r.id, i + 2);
      this.written.set(r.id, JSON.stringify(rows[i + 1]));
    });
    this.dirty = false;
  }
}
