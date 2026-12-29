// Converts records to spreadsheet rows and back. Nested objects become dotted
// columns (amount.cents, amount.currency) so the sheet stays readable by a human.

export type Cell = string | number | boolean;
type Flat = Record<string, Cell>;

const flatten = (value: object, prefix = '', out: Flat = {}): Flat => {
  for (const [k, v] of Object.entries(value)) {
    const key = prefix + k;
    if (v === undefined || v === null) continue;
    if (typeof v === 'object' && !Array.isArray(v)) flatten(v, `${key}.`, out);
    else if (Array.isArray(v)) out[key] = JSON.stringify(v);
    else out[key] = v as Cell;
  }
  return out;
};

const unflatten = (flat: Flat): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(flat)) {
    const parts = key.split('.');
    let node = out;
    for (const p of parts.slice(0, -1)) node = (node[p] ??= {}) as Record<string, unknown>;
    node[parts[parts.length - 1]] = v;
  }
  return out;
};

/** Header row first, then one row per record. Known headers keep their order; new keys are appended. */
export const toRows = (records: readonly object[], knownHeaders: readonly string[] = []): Cell[][] => {
  const flats = records.map((r) => flatten(r));
  const headers = [...knownHeaders];
  for (const f of flats) for (const k of Object.keys(f)) if (!headers.includes(k)) headers.push(k);
  return [headers, ...flats.map((f) => headers.map((h) => f[h] ?? ''))];
};

/** Inverse of toRows. Empty cells are left out, so optional fields stay undefined. */
export const fromRows = <T>(rows: readonly (readonly Cell[])[]): { headers: string[]; records: T[] } => {
  const [headerRow = [], ...body] = rows;
  const headers = headerRow.map(String);
  const records = body
    .filter((row) => row.some((c) => c !== ''))
    .map((row) => {
      const flat: Flat = {};
      headers.forEach((h, i) => {
        const c = row[i];
        if (h && c !== undefined && c !== '') flat[h] = c;
      });
      return unflatten(flat) as T;
    });
  return { headers, records };
};
