// Thin fetch wrapper over the Drive and Sheets REST APIs. Finds or creates the
// user's ExpenSpot spreadsheet in their own Drive; that file is the app's database.
import { SharedError } from '../../domain/appError';
import type { Cell } from './rows';

const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const APP_PROP = { key: 'expenspot', value: 'v1' };
const FILE_KEY = 'expenspot:google:spreadsheet';

export class SessionExpiredError extends SharedError {
  constructor() {
    super('sessionExpired');
  }
}

export class SheetsClient {
  private constructor(
    private readonly token: string,
    readonly spreadsheetId: string,
  ) {}

  get url(): string {
    return `https://docs.google.com/spreadsheets/d/${this.spreadsheetId}/edit`;
  }

  /** Opens the user's ExpenSpot spreadsheet, creating it (with every tab) on first use. */
  static async open(token: string, ownerEmail: string, tabs: readonly string[]): Promise<SheetsClient> {
    const cacheKey = `${FILE_KEY}:${ownerEmail}`;
    const id = localStorage.getItem(cacheKey) ?? (await find(token)) ?? (await create(token, tabs));
    localStorage.setItem(cacheKey, id);
    const client = new SheetsClient(token, id);
    try {
      await client.ensureTabs(tabs);
    } catch (e) {
      // Cached id of a file that was deleted: forget it and start again.
      if (e instanceof HttpError && e.status === 404) {
        localStorage.removeItem(cacheKey);
        return SheetsClient.open(token, ownerEmail, tabs);
      }
      throw e;
    }
    return client;
  }

  async readTabs(tabs: readonly string[]): Promise<Record<string, Cell[][]>> {
    const q = new URLSearchParams({ valueRenderOption: 'UNFORMATTED_VALUE' });
    for (const t of tabs) q.append('ranges', quote(t));
    const res = await api<{ valueRanges: { values?: Cell[][] }[] }>(
      this.token,
      `${SHEETS}/${this.spreadsheetId}/values:batchGet?${q}`,
    );
    return Object.fromEntries(tabs.map((t, i) => [t, res.valueRanges[i]?.values ?? []]));
  }

  /** Replaces the whole content of a tab. */
  async writeTab(tab: string, rows: Cell[][]): Promise<void> {
    const base = `${SHEETS}/${this.spreadsheetId}/values`;
    await api(this.token, `${base}/${encodeURIComponent(quote(tab))}:clear`, { method: 'POST', body: '{}' });
    await api(this.token, `${base}/${encodeURIComponent(quote(tab))}?valueInputOption=RAW`, {
      method: 'PUT',
      body: JSON.stringify({ values: rows }),
    });
  }

  /** Adds rows below the last one; returns the sheet row number of the first added row. */
  async appendRows(tab: string, rows: Cell[][]): Promise<number> {
    const range = encodeURIComponent(`${quote(tab)}!A1`);
    const res = await api<{ updates?: { updatedRange?: string } }>(
      this.token,
      `${SHEETS}/${this.spreadsheetId}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      { method: 'POST', body: JSON.stringify({ values: rows }) },
    );
    // e.g. "'ReceiptLines'!A1201:L1224"
    const first = /![A-Z]+(\d+)/.exec(res.updates?.updatedRange ?? '')?.[1];
    if (!first) throw new Error(`Google Sheets did not say where rows were added in ${tab}.`);
    return Number(first);
  }

  /** Overwrites whole rows in place, all in one request. */
  async updateRows(tab: string, updates: { row: number; values: Cell[] }[]): Promise<void> {
    await api(this.token, `${SHEETS}/${this.spreadsheetId}/values:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: updates.map((u) => ({
          range: `${quote(tab)}!A${u.row}:${columnLetter(u.values.length)}${u.row}`,
          values: [u.values],
        })),
      }),
    });
  }

  private async ensureTabs(tabs: readonly string[]): Promise<void> {
    const meta = await api<{ sheets: { properties: { title: string } }[] }>(
      this.token,
      `${SHEETS}/${this.spreadsheetId}?fields=sheets.properties.title`,
    );
    const have = new Set(meta.sheets.map((s) => s.properties.title));
    const missing = tabs.filter((t) => !have.has(t));
    if (!missing.length) return;
    await api(this.token, `${SHEETS}/${this.spreadsheetId}:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({ requests: missing.map((title) => ({ addSheet: { properties: { title } } })) }),
    });
  }
}

const find = async (token: string): Promise<string | null> => {
  const q = `appProperties has { key='${APP_PROP.key}' and value='${APP_PROP.value}' } and trashed = false`;
  const res = await api<{ files: { id: string }[] }>(
    token,
    `${DRIVE}?${new URLSearchParams({ q, fields: 'files(id)', orderBy: 'createdTime', pageSize: '1' })}`,
  );
  return res.files[0]?.id ?? null;
};

const create = async (token: string, tabs: readonly string[]): Promise<string> => {
  const sheet = await api<{ spreadsheetId: string }>(token, SHEETS, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title: 'ExpenSpot' },
      sheets: tabs.map((title) => ({ properties: { title, gridProperties: { frozenRowCount: 1 } } })),
    }),
  });
  // Tag the file so we find it again from any browser.
  await api(token, `${DRIVE}/${sheet.spreadsheetId}`, {
    method: 'PATCH',
    body: JSON.stringify({ appProperties: { [APP_PROP.key]: APP_PROP.value } }),
  });
  return sheet.spreadsheetId;
};

const quote = (tab: string) => `'${tab.replace(/'/g, "''")}'`;

class HttpError extends SharedError {
  constructor(
    readonly status: number,
    reason: string,
  ) {
    super('googleApi', { status, reason });
  }
}

const api = async <T = unknown>(token: string, url: string, init: RequestInit = {}): Promise<T> => {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  if (res.status === 401) throw new SessionExpiredError();
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new HttpError(res.status, body?.error?.message ?? res.statusText);
  }
  return (await res.json()) as T;
};

/** 1 → A, 26 → Z, 27 → AA. */
export const columnLetter = (n: number): string => {
  let s = '';
  for (let x = Math.max(1, n); x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
};
