// For tests only: a Drive and Sheets in memory, behind fetch, with what this app uses of them.
import type { Cell } from './rows';

interface FakeFile {
  id: string;
  name: string;
  mimeType: string;
  parents: string[];
  trashed: boolean;
  appProperties: Record<string, string>;
  tabs: { title: string; sheetId: number; rows: Cell[][] }[];
}

const TOP = 'top-folder';

export class FakeGoogle {
  readonly files: FakeFile[] = [];
  /** Every request, as "METHOD path". */
  readonly requests: string[] = [];
  /** Answers a request with this status instead, when it gives one. */
  fail: (request: string) => number | undefined = () => undefined;
  /** What the app may not see: which folder a file is in. */
  hidesParents = false;
  private n = 0;

  add(file: Partial<Omit<FakeFile, 'tabs'>> & { tabs?: Record<string, Cell[][]> }): FakeFile {
    const added: FakeFile = {
      id: `file-${++this.n}`,
      name: 'Untitled',
      mimeType: 'application/vnd.google-apps.spreadsheet',
      parents: [TOP],
      trashed: false,
      appProperties: {},
      ...file,
      tabs: Object.entries(file.tabs ?? { Sheet1: [] }).map(([title, rows]) => ({ title, sheetId: ++this.n, rows })),
    };
    this.files.push(added);
    return added;
  }

  named(name: string): FakeFile {
    const found = this.files.filter((f) => f.name === name && !f.trashed);
    if (found.length !== 1) throw new Error(`${found.length} files are called ${name}`);
    return found[0];
  }

  rows(name: string, tab: string): Cell[][] | undefined {
    return this.named(name).tabs.find((t) => t.title === tab)?.rows;
  }

  readonly fetch = async (input: string, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(input);
    const method = init.method ?? 'GET';
    const path = decodeURIComponent(url.pathname);
    const request = `${method} ${path}`;
    this.requests.push(request);
    await Promise.resolve();
    const failure = this.fail(request);
    if (failure) return Response.json({ error: { message: 'made to fail' } }, { status: failure });
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    const answer = path.startsWith('/drive/v3/files') ? this.drive(method, path, url.searchParams, body) : this.sheets(method, path, url.searchParams, body);
    return answer ? Response.json(answer) : Response.json({ error: { message: 'not found' } }, { status: 404 });
  };

  private drive(method: string, path: string, q: URLSearchParams, body: Partial<FakeFile>): unknown {
    const shown = ({ id, name, parents, appProperties }: FakeFile) => ({ id, name, appProperties, ...(!this.hidesParents && { parents }) });
    const id = path.split('/')[4];
    if (!id && method === 'GET') {
      const [, key, value] = /key='([^']+)' and value='([^']+)'/.exec(q.get('q')!)!;
      return { files: this.files.filter((f) => !f.trashed && f.appProperties[key] === value).slice(0, 1).map(shown) };
    }
    if (!id) return shown(this.add({ ...JSON.parse(JSON.stringify(body)), tabs: undefined }));
    const file = this.files.find((f) => f.id === id);
    if (!file) return undefined;
    if (method === 'PATCH') {
      if (body.name) file.name = body.name;
      Object.assign(file.appProperties, body.appProperties);
      const [to, from] = [q.get('addParents'), q.get('removeParents')];
      if (to) file.parents = [...file.parents.filter((p) => p !== from), to];
    }
    return shown(file);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private sheets(method: string, path: string, q: URLSearchParams, body: any): unknown {
    const [, id, rest = ''] = /^\/v4\/spreadsheets\/([^/:]+)(.*)$/.exec(path)!;
    const file = this.files.find((f) => f.id === id);
    if (!file) return undefined;
    const tabOf = (range: string) => {
      const title = /^'(.+)'/.exec(range)![1];
      const tab = file.tabs.find((t) => t.title === title);
      if (!tab) throw new Error(`No tab ${title} in ${file.name}`);
      return tab;
    };
    if (rest === ':batchUpdate') {
      for (const r of body.requests) {
        if (r.addSheet) file.tabs.push({ title: r.addSheet.properties.title, sheetId: ++this.n, rows: [] });
        if (r.deleteSheet) file.tabs = file.tabs.filter((t) => t.sheetId !== r.deleteSheet.sheetId);
      }
      return {};
    }
    if (rest === '/values:batchGet') {
      // Like Google: no empty cells or rows at the end.
      const read = (rows: Cell[][]) => {
        const short = rows.map((r) => r.slice(0, r.reduce((n: number, c, i) => (c === '' ? n : i + 1), 0)));
        while (short.length && !short[short.length - 1].length) short.pop();
        return short;
      };
      return { valueRanges: q.getAll('ranges').map((range) => ({ values: read(tabOf(range).rows) })) };
    }
    if (rest === '/values:batchUpdate') {
      for (const { range, values } of body.data) tabOf(range).rows[Number(/!A(\d+)/.exec(range)![1]) - 1] = values[0];
      return {};
    }
    if (rest.startsWith('/values/')) {
      const tab = tabOf(rest.slice('/values/'.length));
      if (rest.endsWith(':clear')) tab.rows = [];
      else if (method === 'PUT') tab.rows = body.values;
      else if (rest.endsWith(':append')) {
        const first = tab.rows.length + 1;
        tab.rows.push(...body.values);
        return { updates: { updatedRange: `'${tab.title}'!A${first}:Z${tab.rows.length}` } };
      }
      return {};
    }
    return { sheets: file.tabs.map(({ title, sheetId }) => ({ properties: { title, sheetId } })) };
  }
}

/** localStorage, for tests that run outside a browser. */
export const fakeStorage = (): Storage => {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    key: (i) => [...items.keys()][i] ?? null,
    getItem: (k) => items.get(k) ?? null,
    setItem: (k, v) => void items.set(k, String(v)),
    removeItem: (k) => void items.delete(k),
    clear: () => items.clear(),
  };
};
