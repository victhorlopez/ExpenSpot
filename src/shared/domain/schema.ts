// What the records of a spreadsheet tab must look like, and the check of one row against it. Pure.
// Loose on purpose: it finds what the app cannot use, not what is unlikely. What only looks different,
// such as a number in a text column, is put right without a word.

export type ProblemKind = 'missing' | 'number' | 'date' | 'option' | 'list' | 'repeatedId';

interface Problem {
  readonly problem: ProblemKind;
  /** The column, as in the header row: "amount.cents". */
  readonly column: string;
}

type Read<V> = { readonly value: V } | Problem;

/** Reads one value. `same` only exists for the compiler: a field of another type, or optional where it is not, is an error. */
export interface Field<V> {
  readonly read: (cell: unknown) => Read<V>;
  readonly same?: (value: V) => V;
}

/** One field for each property of a record, no more and no less. */
export type Schema<T> = { readonly [K in keyof T]-?: Field<T[K]> };

const bad = (problem: ProblemKind): Problem => ({ problem, column: '' });
const isBlank = (cell: unknown) => cell === undefined || cell === null || cell === '';
const field = <V>(read: (cell: unknown) => Read<V>): Field<V> => ({ read });
/** A field that must be filled in. */
const filled = <V>(read: (cell: unknown) => Read<V>) => field<V>((cell) => (isBlank(cell) ? bad('missing') : read(cell)));

/** Any text. An empty one is saved as an empty cell, so that is no problem. */
export const text = () => field<string>((cell) => ({ value: isBlank(cell) ? '' : String(cell) }));

/** Text that says which record this is, or which one it belongs to. */
export const id = () => filled<string>((cell) => ({ value: String(cell) }));

export const number = () =>
  filled<number>((cell) => {
    const value = typeof cell === 'string' && /^\s*-?\d+(\.\d+)?\s*$/.test(cell) ? Number(cell) : cell;
    return typeof value === 'number' && Number.isFinite(value) ? { value } : bad('number');
  });

const DAY = 86_400_000;
/** Dates typed into Google Sheets become the days since this one. */
const SHEETS_START = Date.UTC(1899, 11, 30);
/** 1954 to 2119: other numbers are more likely a mistake. */
const fromSheets = (cell: unknown) => (typeof cell === 'number' && cell > 20_000 && cell < 80_000 ? new Date(SHEETS_START + Math.round(cell * DAY)).toISOString() : cell);

/** A day, YYYY-MM-DD. */
export const date = () =>
  filled<string>((cell) => {
    const value = typeof cell === 'number' ? String(fromSheets(cell)).slice(0, 10) : cell;
    const time = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(value) : NaN;
    // 2026-02-30 is read as a day in March.
    return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value as string) ? { value: value as string } : bad('date');
  });

/** A moment, as an ISO timestamp. */
export const time = () =>
  filled<string>((cell) => {
    const value = fromSheets(cell);
    return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value) && !Number.isNaN(Date.parse(value)) ? { value } : bad('date');
  });

export const option = <const O extends string>(options: readonly O[]) =>
  filled<O>((cell) => (options.includes(cell as O) ? { value: cell as O } : bad('option')));

/** Text of a certain form, such as "bank:" and a name. */
export const form = <V extends string>(pattern: RegExp) =>
  filled<V>((cell) => (pattern.test(String(cell)) ? { value: String(cell) as V } : bad('option')));

/** A list, saved as JSON in one cell. What is in it is not checked. */
export const list = <I>() =>
  field<readonly I[]>((cell) => {
    if (isBlank(cell)) return { value: [] };
    try {
      const value: unknown = typeof cell === 'string' ? JSON.parse(cell) : cell;
      return Array.isArray(value) ? { value: value as I[] } : bad('list');
    } catch {
      return bad('list');
    }
  });

/** Words, saved like a list. One typed by hand is just that word. */
export const words = () => field<readonly string[]>((cell) => (typeof cell === 'string' && cell && !cell.startsWith('[') ? { value: [cell] } : list<string>().read(cell)));

/** Not checked. */
export const anything = <V>() => field<V>((cell) => ({ value: cell as V }));

export const optional = <V>({ read }: Field<V>) => field<V | undefined>((cell) => (isBlank(cell) ? { value: undefined } : read(cell)));

/** Values that belong together, in columns such as "amount.cents" and "amount.currency". */
export const group = <T extends object>(schema: Schema<T>) => field<T>((cell) => checkRecord(schema, typeof cell === 'object' && cell ? cell : {}));

/** The record with its values put right, or its first problem. Columns the schema does not know are kept. */
export const checkRecord = <T extends object>(schema: Schema<T>, raw: object): Read<T> => {
  const record: Record<string, unknown> = { ...raw };
  for (const [name, { read }] of Object.entries(schema) as [string, Field<unknown>][]) {
    const result = read(record[name]);
    if ('problem' in result) return { problem: result.problem, column: result.column ? `${name}.${result.column}` : name };
    if (result.value === undefined) delete record[name];
    else record[name] = result.value;
  }
  return { value: record as T };
};
