// Joins the apps: gives each its own services, from its own file. One that cannot be opened does not stop the others.
import { useMemo } from 'react';
import { createExpenseServices, type ExpenseServices } from '../../financespot/bootstrap/createExpenseServices';
import { demoExpenseStores, openExpenseStores, type ExpenseStores } from '../../financespot/bootstrap/stores';
import { createFitServices, fitChangesWaiting, hasFitCopy, type FitServices } from '../../fitspot/bootstrap/createFitServices';
import { demoFitStores, openFitStores, type FitStores } from '../../fitspot/bootstrap/stores';
import type { Cell } from '../../shared/adapters/google/rows';
import type { RowProblem, TabWriter } from '../../shared/adapters/google/SheetsRecordStore';
import { LOCAL_PROFILE, localStore, openFinanceFile, openFitFile, storesOn, type CheckedStores } from './files';
import { oncePerSession, useAppFile } from './useAppFile';
import type { GoogleAccount } from './useGoogleAccount';

/** One app, as far as it could be opened. */
export interface OpenApp<S> {
  /** Undefined while its file opens, or when it could not be opened. */
  services?: S;
  /** True when showing generated sample data that is never saved. */
  demo: boolean;
  /** Changes when the pages must start again with other data. */
  dataKey: string;
  /** Link to the Google spreadsheet holding the data, when signed in. */
  sheetUrl?: string;
  /** Rows of the spreadsheet that cannot be used now. */
  problems: () => RowProblem[];
  error?: Error;
  retry: () => void;
}

export interface SheetFileStores {
  expense: CheckedStores<ExpenseStores>;
  fit: CheckedStores<FitStores>;
}

interface Options {
  account: GoogleAccount;
  /** Whether to open its file: only when the user goes to the app. */
  wanted: boolean;
  /** Whether to show sample data when nobody is signed in. */
  sampleData: boolean;
  /** Dev only, see openSheetFileStores. */
  sheetFile?: SheetFileStores;
}

const openFinance = oncePerSession(openFinanceFile);
const openFit = oncePerSession(openFitFile);

/** Writes nowhere: the stores keep the changes in memory. */
const NOWHERE: TabWriter = { writeTab: async () => {}, appendRows: async () => 0, updateRows: async () => {} };
const NO_PROBLEMS = () => [];

/** Dev only: exported spreadsheets, held in memory. Edits work but are gone on reload. */
export const openSheetFileStores = async (): Promise<SheetFileStores> => {
  const res = await fetch('/sheet-dev');
  if (!res.ok) throw new Error(`Could not read the exported spreadsheets (${res.status})`);
  const tabs = (await res.json()) as Record<string, (Cell | null)[][]>;
  const data = Object.fromEntries(Object.entries(tabs).map(([tab, rows]) => [tab, rows.map((row) => row.map((c) => c ?? ''))]));
  return { expense: storesOn(NOWHERE, data, openExpenseStores), fit: storesOn(NOWHERE, data, openFitStores) };
};

export const useExpenseApp = ({ account, wanted, sampleData, sheetFile }: Options): OpenApp<ExpenseServices> => {
  const { session } = account;
  const { file, error, retry } = useAppFile(openFinance, session, wanted);
  // Signed-in users always see their own data, never the demo.
  const demo = sampleData && !session && !sheetFile;
  const services = useMemo(() => {
    if (session && !file) return undefined;
    const stores = sheetFile?.expense.stores ?? file?.stores ?? (demo ? demoExpenseStores() : openExpenseStores(localStore));
    return createExpenseServices({ stores, profile: LOCAL_PROFILE, demo, sheetFile: !!sheetFile, accessToken: file?.accessToken });
  }, [!session, file, demo, sheetFile]);
  return { services, demo, dataKey: `${demo}:${file?.sheetUrl ?? 'local'}`, sheetUrl: file?.sheetUrl, problems: (sheetFile?.expense ?? file)?.problems ?? NO_PROBLEMS, error, retry };
};

export const useFitApp = ({ account, wanted, sampleData, sheetFile }: Options): OpenApp<FitServices> => {
  const { session, lastEmail } = account;
  // What was saved without a connection is sent as soon as possible, whichever app is open.
  const { file, error, retry } = useAppFile(openFit, session, wanted || (!!lastEmail && fitChangesWaiting(lastEmail)));
  const demo = sampleData && !session && !sheetFile;
  const services = useMemo(() => {
    // Until its file is open, or when it cannot be, FitSpot goes on with this device's copy.
    if (session && !file && !hasFitCopy(session.user.email)) return undefined;
    const stores = sheetFile?.fit.stores ?? file?.stores ?? (demo ? demoFitStores() : openFitStores(localStore));
    return createFitServices({ stores, profile: LOCAL_PROFILE, demo: demo || !!sheetFile, google: file, lastEmail });
  }, [!session, file, demo, sheetFile, lastEmail]);
  return { services, demo, dataKey: `${demo}:${file?.sheetUrl ?? 'local'}`, sheetUrl: file?.sheetUrl, problems: (sheetFile?.fit ?? file)?.problems ?? NO_PROBLEMS, error, retry };
};
