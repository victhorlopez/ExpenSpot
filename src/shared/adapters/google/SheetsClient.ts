// Thin fetch wrapper over the Drive and Sheets REST APIs. Finds or creates spreadsheets
// in the user's own Drive, one per app, in a MyAppSpot folder; they are the apps' databases.
import { SharedError } from '../../domain/appError';
import type { Cell } from './rows';

const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE = 'https://www.googleapis.com/drive/v3/files';

/** A hidden mark on a file: only this app sees it, and it stays when the user renames or moves the file. */
export interface DriveTag {
  readonly key: string;
  readonly value: string;
}

/** One app's spreadsheet. */
export interface SheetFile {
  /** How the file is found again, from any browser: never change it. */
  readonly tag: DriveTag;
  /** Where this browser remembers the file's id. */
  readonly cacheKey: string;
  /** Its name when it is created; the user may change it. */
  readonly title: string;
  readonly tabs: readonly string[];
  /**
   * How its data is written, as a whole number. Raise it with a change that an older version of the app
   * would misread or damage; a new optional column is not one. An older app then leaves the file alone.
   */
  readonly version: number;
}

/** Hidden on each file: the highest version that wrote to it. A file without it is from version 1. */
const VERSION_KEY = 'version';

const FOLDER = { title: 'MyAppSpot', tag: { key: 'maxispot', value: 'folder' } };
const FOLDER_TYPE = 'application/vnd.google-apps.folder';
const SHEET_TYPE = 'application/vnd.google-apps.spreadsheet';

interface Tab {
  title: string;
  sheetId: number;
}

interface DriveInfo {
  id: string;
  name?: string;
  parents?: string[];
  appProperties?: Record<string, string>;
}
const INFO = 'id,name,parents,appProperties';

export class SessionExpiredError extends SharedError {
  constructor() {
    super('sessionExpired');
  }
}

/** The file was written by a newer version of the app than this one. */
export class NewerFileError extends SharedError {
  constructor() {
    super('fileNewer');
  }
}

export class SheetsClient {
  private known?: Tab[];
  private knownInfo?: Promise<DriveInfo>;

  private constructor(
    private readonly token: string,
    readonly spreadsheetId: string,
  ) {}

  get url(): string {
    return `https://docs.google.com/spreadsheets/d/${this.spreadsheetId}/edit`;
  }

  /** Opens a spreadsheet, creating it (with every tab) on first use. */
  static async open(token: string, ownerEmail: string, file: SheetFile): Promise<SheetsClient> {
    const existing = await SheetsClient.openExisting(token, ownerEmail, file);
    if (existing) await existing.claim(file.version);
    const client = existing ?? new SheetsClient(token, await createFile(token, file));
    await client.ensureTabs(file.tabs, !existing);
    localStorage.setItem(cacheKeyOf(file, ownerEmail), client.spreadsheetId);
    return client;
  }

  /** The spreadsheet as it is, or undefined when the user has none. */
  static async openExisting(token: string, ownerEmail: string, file: SheetFile): Promise<SheetsClient | undefined> {
    const cached = localStorage.getItem(cacheKeyOf(file, ownerEmail));
    if (cached) {
      const client = new SheetsClient(token, cached);
      try {
        await Promise.all([client.tabNames(), client.info()]);
        return client;
      } catch (e) {
        // The id of a file that was deleted: forget it and look again.
        if (!(e instanceof HttpError && e.status === 404)) throw e;
        localStorage.removeItem(cacheKeyOf(file, ownerEmail));
      }
    }
    const found = await find(token, file.tag);
    return found && new SheetsClient(token, found.id);
  }

  async tabNames(): Promise<string[]> {
    return (await this.tabs()).map((t) => t.title);
  }

  /** Before anything is written: stops when the file is newer than the app, and marks an older one as this version's. */
  private async claim(version: number): Promise<void> {
    const mark = (await this.info()).appProperties?.[VERSION_KEY];
    if (Number(mark ?? 1) > version) throw new NewerFileError();
    if (mark !== String(version)) await this.setTag({ key: VERSION_KEY, value: String(version) });
  }

  /** A hidden mark set earlier with setTag. */
  async tagOf(key: string): Promise<string | undefined> {
    return (await this.info()).appProperties?.[key];
  }

  async setTag({ key, value }: DriveTag): Promise<void> {
    await api(this.token, `${DRIVE}/${this.spreadsheetId}`, { method: 'PATCH', body: JSON.stringify({ appProperties: { [key]: value } }) });
    this.knownInfo = undefined;
  }

  /**
   * Once per file, marked with `done`: gives a file from before there was a folder its new name and
   * puts it in the folder. A name or a place the user chose is left alone.
   */
  async adopt({ from, to, done }: { from: string; to: string; done: DriveTag }): Promise<void> {
    const file = await this.info();
    if (file.appProperties?.[done.key] === done.value) return;
    const folder = await ensureFolder(this.token);
    // The app cannot ask which folder is the top one, but its own folder was made there.
    const top = folder.parents?.[0];
    const move = top && file.parents?.[0] === top ? `?${new URLSearchParams({ addParents: folder.id, removeParents: top })}` : '';
    await api(this.token, `${DRIVE}/${this.spreadsheetId}${move}`, {
      method: 'PATCH',
      body: JSON.stringify({ ...(file.name === from && { name: to }), appProperties: { [done.key]: done.value } }),
    });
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
    if (!rows.length) return;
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

  /** Asked for once, until a mark is set. */
  private info(): Promise<DriveInfo> {
    return (this.knownInfo ??= api<DriveInfo>(this.token, `${DRIVE}/${this.spreadsheetId}?fields=${INFO}`));
  }

  /** Asked for once, until tabs are added. */
  private async tabs(): Promise<Tab[]> {
    if (this.known) return this.known;
    const meta = await api<{ sheets: { properties: Tab }[] }>(
      this.token,
      `${SHEETS}/${this.spreadsheetId}?fields=sheets.properties(title,sheetId)`,
    );
    return (this.known = meta.sheets.map((s) => s.properties));
  }

  /** Adds the tabs that are missing. A new file also loses the empty tab Google puts in it. */
  private async ensureTabs(tabs: readonly string[], isNew: boolean): Promise<void> {
    const have = await this.tabs();
    const missing = tabs.filter((t) => !have.some((h) => h.title === t));
    if (!missing.length) return;
    this.known = undefined;
    await api(this.token, `${SHEETS}/${this.spreadsheetId}:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          ...missing.map((title) => ({ addSheet: { properties: { title, ...(isNew && { gridProperties: { frozenRowCount: 1 } }) } } })),
          ...(isNew ? have.map(({ sheetId }) => ({ deleteSheet: { sheetId } })) : []),
        ],
      }),
    });
  }
}

const cacheKeyOf = (file: SheetFile, ownerEmail: string) => `${file.cacheKey}:${ownerEmail}`;

const find = async (token: string, tag: DriveTag): Promise<DriveInfo | undefined> => {
  const q = `appProperties has { key='${tag.key}' and value='${tag.value}' } and trashed = false`;
  const res = await api<{ files: DriveInfo[] }>(
    token,
    `${DRIVE}?${new URLSearchParams({ q, fields: `files(${INFO})`, orderBy: 'createdTime', pageSize: '1' })}`,
  );
  return res.files[0];
};

/** Tagged in the same request that makes it, so a file is never left behind without its tag. */
const create = (token: string, { title, tag, version }: { title: string; tag: DriveTag; version?: number }, mimeType: string, parents?: string[]) =>
  api<DriveInfo>(token, `${DRIVE}?fields=${INFO}`, {
    method: 'POST',
    body: JSON.stringify({ name: title, mimeType, parents, appProperties: { [tag.key]: tag.value, ...(version && { [VERSION_KEY]: String(version) }) } }),
  });

const createFile = async (token: string, file: SheetFile): Promise<string> =>
  (await create(token, file, SHEET_TYPE, [(await ensureFolder(token)).id])).id;

// One search per sign-in: the apps open their files at the same time, and each would make a folder.
const folders = new Map<string, Promise<DriveInfo>>();
const ensureFolder = (token: string): Promise<DriveInfo> => {
  let folder = folders.get(token);
  if (!folder) {
    folder = find(token, FOLDER.tag).then((found) => found ?? create(token, FOLDER, FOLDER_TYPE));
    folders.set(token, folder);
    folder.catch(() => folders.delete(token));
  }
  return folder;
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
