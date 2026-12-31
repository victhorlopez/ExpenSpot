import { checkRecord, type ProblemKind, type Schema } from '../../domain/schema';
import { InMemoryRecordStore } from '../memory/InMemoryRecordStore';
import { readRows, toRows, type Cell } from './rows';

/** The part of SheetsClient this store needs; lets tests use a fake. */
export interface TabWriter {
  /** Replaces the whole tab. */
  writeTab(tab: string, rows: Cell[][]): Promise<void>;
  /** Adds rows after the last one; resolves with the sheet row number of the first. */
  appendRows(tab: string, rows: Cell[][]): Promise<number>;
  /** Overwrites single rows in place (row numbers count the header as 1). */
  updateRows(tab: string, updates: { row: number; values: Cell[] }[]): Promise<void>;
}

/** A row the app cannot use. */
export interface RowProblem {
  readonly tab: string;
  /** Its number in the sheet. */
  readonly row: number;
  readonly column: string;
  readonly problem: ProblemKind;
}

interface UnusedRow extends Omit<RowProblem, 'tab'> {
  readonly cells: readonly Cell[];
  readonly id?: string;
}

/**
 * One record collection kept in one sheet tab. Reads come from memory (loaded
 * once at sign-in). Writes touch only what changed: new records are appended,
 * edited ones are rewritten in their own row, unchanged ones are skipped. The
 * whole tab is rewritten only when a column is added, after a removal, or to
 * recover from a failed write, so saving stays fast however much data there is.
 *
 * Rows that do not fit the schema are left out and reported, and stay in the sheet as they are.
 */
export class SheetsRecordStore<T extends { readonly id: string }> extends InMemoryRecordStore<T> {
  private headers: string[];
  /** Sheet row of each record, and the row as last written (to skip unchanged ones). */
  private readonly rowOf = new Map<string, number>();
  private readonly written = new Map<string, string>();
  private unused: UnusedRow[] = [];
  private writing: Promise<void> = Promise.resolve();
  /** Set when a write failed: the sheet may differ from memory, so rewrite it all next time. */
  private dirty = false;

  constructor(
    private readonly sheets: TabWriter,
    private readonly tab: string,
    rows: readonly (readonly Cell[])[],
    schema: Schema<T>,
  ) {
    super();
    const read = readRows(rows);
    this.headers = read.headers;
    const used = new Map<string, readonly Cell[]>();
    for (const { row, cells, raw } of read.rows) {
      const id = raw.id === undefined ? undefined : String(raw.id);
      const checked = checkRecord(schema, raw);
      if ('problem' in checked) {
        this.unused.push({ row, cells, id, ...checked });
        continue;
      }
      const record = checked.value;
      // The last one counts.
      const earlier = this.rowOf.get(record.id);
      if (earlier) this.unused.push({ row: earlier, cells: used.get(record.id)!, id, problem: 'repeatedId', column: 'id' });
      this.items.set(record.id, record);
      this.rowOf.set(record.id, row);
      used.set(record.id, cells);
      this.written.set(record.id, this.asWritten(cells));
    }
  }

  /** The rows that are left out now, from the top. */
  problems(): RowProblem[] {
    return this.unused
      .map(({ row, column, problem }) => ({ tab: this.tab, row, column, problem }))
      .sort((a, b) => a.row - b.row);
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
    const records = [...new Set(ids)].map((id) => this.items.get(id)).filter((r): r is T => !!r);
    for (const { id } of records) this.replaceUnused(id);
    if (this.dirty) return this.rewriteAll();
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

  /** A record saved again takes the place of its row that could not be used, instead of repeating its id. */
  private replaceUnused(id: string): void {
    if (this.rowOf.has(id)) return;
    const found = this.unused.filter((u) => u.id === id).at(-1);
    if (!found) return;
    this.unused = this.unused.filter((u) => u !== found);
    this.rowOf.set(id, found.row);
    this.written.set(id, this.asWritten(found.cells));
  }

  private async rewriteAll(): Promise<void> {
    const records = [...this.items.values()];
    const [headers, ...rows] = toRows(records, this.headers);
    // In the order of the sheet, with new ones at the end.
    const all = [
      ...records.map((r, i) => ({ id: r.id, cells: rows[i], row: this.rowOf.get(r.id) ?? Infinity, unused: undefined })),
      ...this.unused.map((u) => ({ id: undefined, cells: pad(u.cells, headers.length), row: u.row, unused: u })),
    ].sort((a, b) => (a.row === b.row ? 0 : a.row - b.row));
    await this.sheets.writeTab(this.tab, [headers, ...all.map((r) => r.cells)]);
    this.headers = headers as string[];
    this.rowOf.clear();
    this.written.clear();
    this.unused = [];
    all.forEach(({ id, cells, unused }, i) => {
      if (unused) this.unused.push({ ...unused, row: i + 2 });
      else {
        this.rowOf.set(id, i + 2);
        this.written.set(id, JSON.stringify(cells));
      }
    });
    this.dirty = false;
  }

  /** The API leaves out empty cells at the end of a row; without that it compares with toRows(). */
  private asWritten(cells: readonly Cell[]): string {
    return JSON.stringify(pad(cells, this.headers.length).slice(0, this.headers.length));
  }
}

/** Longer rows stay as they are: someone may have written next to the table. */
const pad = (cells: readonly Cell[], length: number): Cell[] => [...cells, ...Array<Cell>(Math.max(0, length - cells.length)).fill('')];
