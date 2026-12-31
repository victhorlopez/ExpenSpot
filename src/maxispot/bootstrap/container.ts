// Joins the apps: opens where the data is kept, once for both, and gives each app its own stores.
import { createExpenseServices, type ExpenseServices } from '../../financespot/bootstrap/createExpenseServices';
import { demoExpenseStores, EXPENSE_PLACES, openExpenseStores, type ExpenseStores } from '../../financespot/bootstrap/stores';
import { createFitServices, type FitServices } from '../../fitspot/bootstrap/createFitServices';
import { demoFitStores, FIT_PLACES, openFitStores, type FitStores } from '../../fitspot/bootstrap/stores';
import type { GoogleSession } from '../../shared/adapters/google/GoogleAuth';
import { fromRows, type Cell } from '../../shared/adapters/google/rows';
import { SheetsClient } from '../../shared/adapters/google/SheetsClient';
import { SheetsRecordStore } from '../../shared/adapters/google/SheetsRecordStore';
import { LocalStorageRecordStore } from '../../shared/adapters/local/LocalStorageRecordStore';
import { InMemoryRecordStore } from '../../shared/adapters/memory/InMemoryRecordStore';
import type { RecordStore } from '../../shared/application/ports';
import { tabsOf, type OpenStore, type StorePlace } from '../../shared/bootstrap/stores';

export interface AppServices {
  expense: ExpenseServices;
  fit: FitServices;
  /** True when showing generated sample data that is never saved. */
  demo: boolean;
  /** Link to the Google spreadsheet holding the data, when signed in. */
  sheetUrl?: string;
}

export interface Stores {
  expense: ExpenseStores;
  fit: FitStores;
}

/** What signing in with Google provides: Sheets-backed stores plus the token for the relay. */
export interface GoogleData {
  stores: Stores;
  sheetUrl: string;
  accessToken: string;
  email: string;
}

const PLACES: StorePlace[] = [...Object.values(EXPENSE_PLACES), ...Object.values(FIT_PLACES)];
const PROFILE_TAB = 'Profile';

const openStores = (open: OpenStore): Stores => ({ expense: openExpenseStores(open), fit: openFitStores(open) });

const localStore =
  (profile: string): OpenStore =>
  <T extends { readonly id: string }>({ local }: StorePlace) =>
    new LocalStorageRecordStore<T>(`expenspot:${profile}:${local}`);

/** Dev only: the exported spreadsheet, held in memory. Edits work but are gone on reload. */
export const openSheetFileStores = async (): Promise<Stores> => {
  const res = await fetch('/sheet-dev');
  if (!res.ok) throw new Error(`Could not read ExpenSpot.xlsx (${res.status})`);
  const tabs = (await res.json()) as Record<string, (Cell | null)[][]>;
  return openStores(<T extends { readonly id: string }>({ tab }: StorePlace) =>
    new InMemoryRecordStore(fromRows<T>((tabs[tab] ?? []).map((row) => row.map((c) => c ?? ''))).records));
};

/**
 * Opens (or creates) the user's ExpenSpot spreadsheet and returns stores backed by it.
 * The first time, anything saved locally before signing in is copied up.
 */
export const openGoogleStores = async (
  session: GoogleSession,
  profile = 'personal',
): Promise<GoogleData> => {
  const names = [...tabsOf(EXPENSE_PLACES), ...tabsOf(FIT_PLACES)];
  const sheets = await SheetsClient.open(session.accessToken, session.user.email, [PROFILE_TAB, ...names]);
  const data = await sheets.readTabs([PROFILE_TAB, ...names]);
  // Kept by tab, so the first-time copy below writes through the same stores the apps use.
  const opened = new Map<string, RecordStore<{ readonly id: string }>>();
  const stores = openStores(<T extends { readonly id: string }>({ tab }: StorePlace) => {
    const store = new SheetsRecordStore<T>(sheets, tab, data[tab]);
    opened.set(tab, store as unknown as RecordStore<{ readonly id: string }>);
    return store;
  });

  const sheetIsEmpty = names.every((t) => data[t].length <= 1);
  if (sheetIsEmpty) {
    for (const place of PLACES) {
      const records = await localStore(profile)(place).list();
      if (records.length) await opened.get(place.tab)!.saveMany(records);
    }
  }

  await sheets.writeTab(PROFILE_TAB, profileRows(session, data[PROFILE_TAB]));
  return { stores, sheetUrl: sheets.url, accessToken: session.accessToken, email: session.user.email };
};

/** Key/value rows describing the account; firstSignIn is kept from the existing tab. */
const profileRows = (session: GoogleSession, existing: readonly (readonly unknown[])[]) => {
  const previous = new Map(existing.map((r) => [String(r[0]), r[1]]));
  const now = new Date().toISOString();
  return [
    ['field', 'value'],
    ['email', session.user.email],
    ['name', session.user.name],
    ['picture', session.user.picture ?? ''],
    ['firstSignIn', String(previous.get('firstSignIn') ?? now)],
    ['lastSignIn', now],
  ];
};

export const createServices = ({
  profile = 'personal',
  demo = false,
  google,
  sheetFile,
  lastEmail,
}: {
  profile?: string;
  demo?: boolean;
  google?: GoogleData;
  sheetFile?: Stores;
  /** Who used the app last, when not signed in: their training goes on offline. */
  lastEmail?: string | null;
} = {}): AppServices => {
  const stores =
    sheetFile ??
    (demo ? { expense: demoExpenseStores(), fit: demoFitStores() } : (google?.stores ?? openStores(localStore(profile))));
  return {
    expense: createExpenseServices({ stores: stores.expense, profile, demo, sheetFile: !!sheetFile, accessToken: google?.accessToken }),
    fit: createFitServices({ stores: stores.fit, profile, demo: demo || !!sheetFile, google, lastEmail }),
    demo,
    sheetUrl: demo ? undefined : google?.sheetUrl,
  };
};
