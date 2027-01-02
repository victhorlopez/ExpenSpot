// The spreadsheets behind MyAppSpot: one per app and one for the settings. Each is opened on its
// own, so an app never needs, or waits for, another one's file.
import { EXPENSE_PLACES, openExpenseStores, type ExpenseStores } from '../../financespot/bootstrap/stores';
import { FIT_PLACES, openFitStores, type FitStores } from '../../fitspot/bootstrap/stores';
import type { GoogleSession } from '../../shared/adapters/google/GoogleAuth';
import type { Cell } from '../../shared/adapters/google/rows';
import { SheetsClient, type SheetFile } from '../../shared/adapters/google/SheetsClient';
import { SheetsRecordStore, type RowProblem, type TabWriter } from '../../shared/adapters/google/SheetsRecordStore';
import { LocalStorageRecordStore } from '../../shared/adapters/local/LocalStorageRecordStore';
import type { RecordStore } from '../../shared/application/ports';
import { tabsOf, type CheckedPlace, type OpenStore, type StorePlace } from '../../shared/bootstrap/stores';
import { SharedError } from '../../shared/domain/appError';
import { anything, id, type Schema } from '../../shared/domain/schema';
import type { Setting } from '../domain/settings';

export interface CheckedStores<S> {
  stores: S;
  /** The rows that cannot be used now. */
  problems: () => RowProblem[];
}

/** What opening an app's file with Google provides: its stores, plus the token for the relay. */
export interface OpenFile<S> extends CheckedStores<S> {
  sheetUrl: string;
  accessToken: string;
  email: string;
}

/** Data saved in this browser without signing in is under this name. */
export const LOCAL_PROFILE = 'personal';

const SETTING: Schema<Setting> = { id: id(), value: anything() };

const PROFILE_TAB = 'Profile';
const SETTINGS_TAB = 'Settings';

/** The first file, from when there was one for everything: it also has FitSpot's old tabs, kept as a backup. */
export const FINANCE_FILE: SheetFile = {
  tag: { key: 'expenspot', value: 'v1' },
  cacheKey: 'expenspot:google:spreadsheet',
  title: 'MyAppSpot - Finance',
  tabs: tabsOf(EXPENSE_PLACES),
  version: 1,
};
export const FIT_FILE: SheetFile = {
  tag: { key: 'maxispot', value: 'fit' },
  cacheKey: 'expenspot:google:fit',
  title: 'MyAppSpot - Fit',
  tabs: tabsOf(FIT_PLACES),
  version: 1,
};
export const SETTINGS_FILE: SheetFile = {
  tag: { key: 'maxispot', value: 'settings' },
  cacheKey: 'expenspot:google:settings',
  title: 'MyAppSpot - Settings',
  tabs: [SETTINGS_TAB, PROFILE_TAB],
  version: 1,
};
const FINANCE_SETTLED = { from: 'ExpenSpot', to: FINANCE_FILE.title, done: { key: 'maxispot', value: 'finance' } };
/** On FitSpot's file once everything from before is in it. */
const FIT_READY = { key: 'ready', value: 'yes' };

export const localStore = <T extends { readonly id: string }>({ local }: StorePlace) =>
  new LocalStorageRecordStore<T>(`expenspot:${LOCAL_PROFILE}:${local}`);

const isEmpty = (data: Record<string, Cell[][]>) => Object.values(data).every((rows) => rows.length <= 1);

/** An app's stores on the tabs of a spreadsheet, each row checked. */
export const storesOn = <S>(sheets: TabWriter, data: Record<string, Cell[][]>, open: (openStore: OpenStore) => S) => {
  const byTab = new Map<string, Pick<SheetsRecordStore<never>, 'saveMany' | 'problems'>>();
  const stores = open(<T extends { readonly id: string }>({ tab, schema }: CheckedPlace<T>) => {
    const store = new SheetsRecordStore<T>(sheets, tab, data[tab] ?? [], schema);
    byTab.set(tab, store);
    return store;
  });
  return { stores, byTab, problems: () => [...byTab.values()].flatMap((s) => s.problems()) };
};

/** Reads an app's tabs. The first time, anything saved in this browser before signing in is copied up. */
const openStores = async <S>(
  sheets: SheetsClient,
  places: Record<string, StorePlace>,
  open: (openStore: OpenStore) => S,
): Promise<CheckedStores<S>> => {
  const data = await sheets.readTabs(tabsOf(places));
  const { stores, byTab, problems } = storesOn(sheets, data, open);
  if (isEmpty(data))
    for (const place of Object.values(places)) {
      const records = await localStore(place).list();
      if (records.length) await byTab.get(place.tab)!.saveMany(records as never[]);
    }
  return { stores, problems };
};

const opened = <S>(session: GoogleSession, sheets: SheetsClient, checked: CheckedStores<S>): OpenFile<S> => ({
  ...checked,
  sheetUrl: sheets.url,
  accessToken: session.accessToken,
  email: session.user.email,
});

export const openFinanceFile = async (session: GoogleSession): Promise<OpenFile<ExpenseStores>> => {
  const sheets = await SheetsClient.open(session.accessToken, session.user.email, FINANCE_FILE);
  const checked = await openStores(sheets, EXPENSE_PLACES, openExpenseStores);
  // Only its name and folder: when it fails, the next sign-in tries again.
  void sheets.adopt(FINANCE_SETTLED).catch(() => undefined);
  return opened(session, sheets, checked);
};

export const openFitFile = async (session: GoogleSession): Promise<OpenFile<FitStores>> => {
  const sheets = await SheetsClient.open(session.accessToken, session.user.email, FIT_FILE);
  const ready = (await sheets.tagOf(FIT_READY.key)) === FIT_READY.value;
  if (!ready) await bringFitTabs(session, sheets);
  const checked = await openStores(sheets, FIT_PLACES, openFitStores);
  if (!ready) await sheets.setTag(FIT_READY);
  return opened(session, sheets, checked);
};

/**
 * FitSpot's tabs were in the first file. Copies them as they are and reads them back to compare. Nothing is
 * saved to the new file before it is marked as ready, so after stopping halfway this can start over.
 */
const bringFitTabs = async (session: GoogleSession, to: SheetsClient): Promise<void> => {
  const from = await SheetsClient.openExisting(session.accessToken, session.user.email, FINANCE_FILE);
  const names = from ? await from.tabNames() : [];
  const old = from ? await from.readTabs(FIT_FILE.tabs.filter((t) => names.includes(t))) : {};
  const now = await to.readTabs(FIT_FILE.tabs);
  for (const tab of FIT_FILE.tabs) if (!sameRows(old[tab] ?? [], now[tab])) await to.writeTab(tab, old[tab] ?? []);
  const copied = await to.readTabs(FIT_FILE.tabs);
  if (!FIT_FILE.tabs.every((tab) => sameRows(old[tab] ?? [], copied[tab]))) throw new SharedError('moveIncomplete');
};

/** Google leaves out empty cells and rows at the end. */
const sameRows = (a: Cell[][], b: Cell[][]): boolean => {
  const trim = <T>(items: T[], unused: (item: T) => boolean) => {
    let end = items.length;
    while (end && unused(items[end - 1])) end--;
    return items.slice(0, end);
  };
  const plain = (rows: Cell[][]) => JSON.stringify(trim(rows.map((row) => trim(row, (c) => c === '')), (row) => !row.length));
  return plain(a) === plain(b);
};

export const openSettingsFile = async (session: GoogleSession): Promise<OpenFile<RecordStore<Setting>>> => {
  const { accessToken, user } = session;
  const sheets = await SheetsClient.open(accessToken, user.email, SETTINGS_FILE);
  const data = await sheets.readTabs(SETTINGS_FILE.tabs);
  const profile = data[PROFILE_TAB].length ? data[PROFILE_TAB] : await firstProfile(session);
  await sheets.writeTab(PROFILE_TAB, profileRows(session, profile));
  const stores = new SheetsRecordStore<Setting>(sheets, SETTINGS_TAB, data[SETTINGS_TAB], SETTING);
  return opened(session, sheets, { stores, problems: () => stores.problems() });
};

/** The Profile tab was in the first file too. */
const firstProfile = async ({ accessToken, user }: GoogleSession): Promise<Cell[][]> => {
  const from = await SheetsClient.openExisting(accessToken, user.email, FINANCE_FILE);
  if (!from || !(await from.tabNames()).includes(PROFILE_TAB)) return [];
  return (await from.readTabs([PROFILE_TAB]))[PROFILE_TAB];
};

/** Key/value rows describing the account; firstSignIn is kept from the existing tab. */
const profileRows = ({ user }: GoogleSession, existing: readonly (readonly unknown[])[]): Cell[][] => {
  const previous = new Map(existing.map((r) => [String(r[0]), r[1]]));
  const now = new Date().toISOString();
  return [
    ['field', 'value'],
    ['email', user.email],
    ['name', user.name],
    ['picture', user.picture ?? ''],
    ['firstSignIn', String(previous.get('firstSignIn') ?? now)],
    ['lastSignIn', now],
  ];
};
