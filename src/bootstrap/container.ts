// Composition root: the only place that knows which adapter implements which port.
import { ComdirectConnector } from '../adapters/out/comdirect/ComdirectConnector';
import { BundledBankDirectory } from '../adapters/out/enablebanking/BundledBankDirectory';
import { EnableBankingConnector } from '../adapters/out/enablebanking/EnableBankingConnector';
import { enableBankingSimulated, enableBankingViaAppsScript } from '../adapters/out/enablebanking/transports';
import { appsScriptRelay } from '../adapters/out/google/AppsScriptRelay';
import type { GoogleSession } from '../adapters/out/google/GoogleAuth';
import { SheetsClient } from '../adapters/out/google/SheetsClient';
import { fromRows, type Cell } from '../adapters/out/google/rows';
import { SheetsRecordStore } from '../adapters/out/google/SheetsRecordStore';
import { RandomIdGenerator } from '../adapters/out/ids/RandomIdGenerator';
import { LocalStorageRecordStore } from '../adapters/out/local/LocalStorageRecordStore';
import { InMemoryImageStore } from '../adapters/out/memory/InMemoryImageStore';
import { InMemoryRecordStore } from '../adapters/out/memory/InMemoryRecordStore';
import { StaticCategoryRepository } from '../adapters/out/memory/StaticCategoryRepository';
import { GeminiReceiptParser } from '../adapters/out/gemini/GeminiReceiptParser';
import { shrinkImage } from '../adapters/out/gemini/shrinkImage';
import { geminiViaAppsScript, geminiViaDevProxy } from '../adapters/out/gemini/transports';
import { IndexedDbPendingScanStore } from '../adapters/out/local/IndexedDbPendingScanStore';
import { DeviceCopyStore, forgetDeviceCopy, hasDeviceCopy } from '../adapters/out/local/DeviceCopyStore';
import { LocalActiveWorkoutStore } from '../adapters/out/local/LocalActiveWorkoutStore';
import { LocalPendingApprovalStore } from '../adapters/out/local/LocalPendingApprovalStore';
import { InMemoryActiveWorkoutStore } from '../adapters/out/memory/InMemoryActiveWorkoutStore';
import { InMemoryPendingScanStore } from '../adapters/out/memory/InMemoryPendingScanStore';
import { zeppApi, zeppViaAppsScript } from '../adapters/out/zepp/ZeppApi';
import { zeppCsv } from '../adapters/out/zepp/zeppCsv';
import type {
  AccountUseCases,
  AnalyticsUseCases,
  BankApprovalUseCases,
  BankImportUseCases,
  CategoryAlertUseCases,
  CategoryRuleUseCases,
  CategoryUseCases,
  ExpenseUseCases,
  HealthUseCases,
  ReceiptUseCases,
  TrainingUseCases,
} from '../application/ports/in';
import type {
  AccountRepository,
  ActiveWorkoutStore,
  BankApprovalRepository,
  BankConnector,
  BankSyncRepository,
  BankTransactionRepository,
  CategoryAlertRepository,
  CategoryRuleRepository,
  CustomCategoryRepository,
  ExpenseRepository,
  HealthProfileRepository,
  IdGenerator,
  ReceiptCorrectionRepository,
  ReceiptLineRepository,
  ReceiptParser,
  RoutineRepository,
  SyncedStore,
  TrainingLogRepository,
  WeighInRepository,
} from '../application/ports/out';
import { ReceiptParserUnavailableError } from '../application/ports/out';
import { AccountService } from '../application/services/AccountService';
import { AnalyticsService } from '../application/services/AnalyticsService';
import { CategoryAlertService } from '../application/services/CategoryAlertService';
import { CategoryRuleService } from '../application/services/CategoryRuleService';
import { CategoryService } from '../application/services/CategoryService';
import { BankApprovalService } from '../application/services/BankApprovalService';
import { BankImportService } from '../application/services/BankImportService';
import { ExpenseService } from '../application/services/ExpenseService';
import { HealthService } from '../application/services/HealthService';
import { ReceiptService } from '../application/services/ReceiptService';
import { TrainingService } from '../application/services/TrainingService';
import { ExpensesSource } from '../application/sources/ExpensesSource';
import { ShoppingSource } from '../application/sources/ShoppingSource';
import { DEFAULT_PRODUCT_CATEGORIES } from '../domain/productCategory';
import { demoData } from './demoData';

export interface AppServices {
  accounts: AccountUseCases;
  expenses: ExpenseUseCases;
  categories: CategoryUseCases;
  receipts: ReceiptUseCases;
  banks: BankImportUseCases;
  approvals: BankApprovalUseCases;
  analytics: AnalyticsUseCases;
  rules: CategoryRuleUseCases;
  alerts: CategoryAlertUseCases;
  training: TrainingUseCases;
  health: HealthUseCases;
  /** FitSpot's changes that wait on this device. */
  fitSync: SyncedStore;
  /** True when FitSpot works from this device's copy, without the spreadsheet. */
  fitOffline: boolean;
  /** True when showing generated sample data that is never saved. */
  demo: boolean;
  /** Link to the Google spreadsheet holding the data, when signed in. */
  sheetUrl?: string;
  /** Whether ticket photos can be read here, or what is missing. */
  scanning: ScanAvailability;
}

export type ScanAvailability = 'ready' | 'sign-in' | 'not-configured';

export interface Stores {
  accounts: AccountRepository;
  expenses: ExpenseRepository;
  lines: ReceiptLineRepository;
  corrections: ReceiptCorrectionRepository;
  bankSync: BankSyncRepository;
  bankTransactions: BankTransactionRepository;
  bankApprovals: BankApprovalRepository;
  categories: CustomCategoryRepository;
  rules: CategoryRuleRepository;
  alerts: CategoryAlertRepository;
  routines: RoutineRepository;
  trainingLog: TrainingLogRepository;
  weighIns: WeighInRepository;
  healthProfile: HealthProfileRepository;
}

/** What signing in with Google provides: Sheets-backed stores plus the token for the comdirect relay. */
export interface GoogleData {
  stores: Stores;
  sheetUrl: string;
  accessToken: string;
  email: string;
}

const localStores = (profile: string): Stores => ({
  accounts: new LocalStorageRecordStore(`expenspot:${profile}:accounts`),
  expenses: new LocalStorageRecordStore(`expenspot:${profile}:expenses`),
  lines: new LocalStorageRecordStore(`expenspot:${profile}:receipt-lines`),
  corrections: new LocalStorageRecordStore(`expenspot:${profile}:receipt-corrections`),
  bankSync: new LocalStorageRecordStore(`expenspot:${profile}:bank-sync`),
  bankTransactions: new LocalStorageRecordStore(`expenspot:${profile}:bank-transactions`),
  bankApprovals: new LocalStorageRecordStore(`expenspot:${profile}:bank-approvals`),
  categories: new LocalStorageRecordStore(`expenspot:${profile}:categories`),
  rules: new LocalStorageRecordStore(`expenspot:${profile}:category-rules`),
  alerts: new LocalStorageRecordStore(`expenspot:${profile}:category-alerts`),
  routines: new LocalStorageRecordStore(`expenspot:${profile}:training-routine`),
  trainingLog: new LocalStorageRecordStore(`expenspot:${profile}:training-log`),
  weighIns: new LocalStorageRecordStore(`expenspot:${profile}:weights`),
  healthProfile: new LocalStorageRecordStore(`expenspot:${profile}:health-profile`),
});

const demoStores = (): Stores => {
  const { accounts, expenses, lines, alerts, routine, trainingLog, weighIns, healthProfile } = demoData(new Date());
  return {
    accounts: new InMemoryRecordStore(accounts),
    expenses: new InMemoryRecordStore(expenses),
    lines: new InMemoryRecordStore(lines),
    corrections: new InMemoryRecordStore(),
    bankSync: new InMemoryRecordStore(),
    bankTransactions: new InMemoryRecordStore(),
    bankApprovals: new InMemoryRecordStore(),
    categories: new InMemoryRecordStore(),
    rules: new InMemoryRecordStore(),
    alerts: new InMemoryRecordStore(alerts),
    routines: new InMemoryRecordStore([routine]),
    trainingLog: new InMemoryRecordStore(trainingLog),
    weighIns: new InMemoryRecordStore(weighIns),
    healthProfile: new InMemoryRecordStore([healthProfile]),
  };
};

const TABS = {
  accounts: 'Accounts',
  expenses: 'Expenses',
  lines: 'ReceiptLines',
  corrections: 'ReceiptCorrections',
  bankSync: 'BankSync',
  bankTransactions: 'BankTransactions',
  bankApprovals: 'BankApprovals',
  categories: 'Categories',
  rules: 'CategoryRules',
  alerts: 'CategoryAlerts',
  routines: 'TrainingRoutine',
  trainingLog: 'TrainingLog',
  weighIns: 'Weights',
  healthProfile: 'HealthProfile',
} as const;
const PROFILE_TAB = 'Profile';

/** Dev only: the exported spreadsheet, held in memory. Edits work but are gone on reload. */
export const openSheetFileStores = async (): Promise<Stores> => {
  const res = await fetch('/sheet-dev');
  if (!res.ok) throw new Error(`Could not read ExpenSpot.xlsx (${res.status})`);
  const tabs = (await res.json()) as Record<string, (Cell | null)[][]>;
  const store = <T extends { readonly id: string }>(tab: string) =>
    new InMemoryRecordStore(fromRows<T>((tabs[tab] ?? []).map((row) => row.map((c) => c ?? ''))).records);
  return {
    accounts: store(TABS.accounts),
    expenses: store(TABS.expenses),
    lines: store(TABS.lines),
    corrections: store(TABS.corrections),
    bankSync: store(TABS.bankSync),
    bankTransactions: store(TABS.bankTransactions),
    bankApprovals: store(TABS.bankApprovals),
    categories: store(TABS.categories),
    rules: store(TABS.rules),
    alerts: store(TABS.alerts),
    routines: store(TABS.routines),
    trainingLog: store(TABS.trainingLog),
    weighIns: store(TABS.weighIns),
    healthProfile: store(TABS.healthProfile),
  };
};

/**
 * Opens (or creates) the user's ExpenSpot spreadsheet and returns stores backed by it.
 * The first time, anything saved locally before signing in is copied up.
 */
export const openGoogleStores = async (
  session: GoogleSession,
  profile = 'personal',
): Promise<GoogleData> => {
  const names = Object.values(TABS);
  const sheets = await SheetsClient.open(session.accessToken, session.user.email, [PROFILE_TAB, ...names]);
  const data = await sheets.readTabs([PROFILE_TAB, ...names]);
  const stores: Stores = {
    accounts: new SheetsRecordStore(sheets, TABS.accounts, data[TABS.accounts]),
    expenses: new SheetsRecordStore(sheets, TABS.expenses, data[TABS.expenses]),
    lines: new SheetsRecordStore(sheets, TABS.lines, data[TABS.lines]),
    corrections: new SheetsRecordStore(sheets, TABS.corrections, data[TABS.corrections]),
    bankSync: new SheetsRecordStore(sheets, TABS.bankSync, data[TABS.bankSync]),
    bankTransactions: new SheetsRecordStore(sheets, TABS.bankTransactions, data[TABS.bankTransactions]),
    bankApprovals: new SheetsRecordStore(sheets, TABS.bankApprovals, data[TABS.bankApprovals]),
    categories: new SheetsRecordStore(sheets, TABS.categories, data[TABS.categories]),
    rules: new SheetsRecordStore(sheets, TABS.rules, data[TABS.rules]),
    alerts: new SheetsRecordStore(sheets, TABS.alerts, data[TABS.alerts]),
    routines: new SheetsRecordStore(sheets, TABS.routines, data[TABS.routines]),
    trainingLog: new SheetsRecordStore(sheets, TABS.trainingLog, data[TABS.trainingLog]),
    weighIns: new SheetsRecordStore(sheets, TABS.weighIns, data[TABS.weighIns]),
    healthProfile: new SheetsRecordStore(sheets, TABS.healthProfile, data[TABS.healthProfile]),
  };

  const sheetIsEmpty = names.every((t) => data[t].length <= 1);
  if (sheetIsEmpty) {
    const local = localStores(profile);
    for (const k of Object.keys(TABS) as (keyof Stores)[]) {
      const records = await local[k].list();
      // Each store only accepts its own record type; the loop pairs them by key.
      if (records.length) await (stores[k] as Stores['expenses']).saveMany(records as never);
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
  const stores = sheetFile ?? (demo ? demoStores() : (google?.stores ?? localStores(profile)));
  const categories = new StaticCategoryRepository(undefined, stores.categories);
  const productCategories = new StaticCategoryRepository(DEFAULT_PRODUCT_CATEGORIES);
  const ids = new RandomIdGenerator();
  const bankConnectors: BankConnector[] = [];
  // Bank pulls and Gemini ticket reading go through the Apps Script relay,
  // which runs with the Google sign-in.
  const relayScript = import.meta.env.VITE_COMDIRECT_SCRIPT_ID;
  if (!demo && google && relayScript)
    bankConnectors.push(new ComdirectConnector(appsScriptRelay(google.accessToken, relayScript)));
  // The simulator's made-up transactions must never reach a real spreadsheet.
  const simulate = __ENABLE_BANKING_SIMULATOR__ && !demo && !google && !sheetFile;
  const enableBanking =
    !demo && google && relayScript
      ? new EnableBankingConnector(enableBankingViaAppsScript(google.accessToken, relayScript))
      : simulate
        ? new EnableBankingConnector(enableBankingSimulated)
        : undefined;
  if (enableBanking) bankConnectors.push(enableBanking);

  return {
    accounts: new AccountService({
      accounts: stores.accounts,
      expenses: stores.expenses,
      sync: stores.bankSync,
      raw: stores.bankTransactions,
      ids,
    }),
    expenses: new ExpenseService(stores.expenses, categories, ids, stores.rules, {
      accounts: stores.accounts,
      lines: stores.lines,
      bankTransactions: stores.bankTransactions,
    }),
    categories: new CategoryService({ categories, expenses: stores.expenses, rules: stores.rules, alerts: stores.alerts }),
    rules: new CategoryRuleService({ rules: stores.rules, categories, expenses: stores.expenses, ids }),
    alerts: new CategoryAlertService({ alerts: stores.alerts, categories, expenses: stores.expenses, ids }),
    ...fitServices(stores, { demo: demo || !!sheetFile, profile, google, lastEmail, ids }),
    receipts: new ReceiptService({
      parser: receiptParser(google, relayScript),
      pending: demo || sheetFile ? new InMemoryPendingScanStore() : new IndexedDbPendingScanStore(),
      images: new InMemoryImageStore(),
      expenses: stores.expenses,
      lines: stores.lines,
      corrections: stores.corrections,
      categories,
      rules: stores.rules,
      productCategories,
      ids,
    }),
    banks: new BankImportService(bankConnectors, {
      accounts: stores.accounts,
      expenses: stores.expenses,
      sync: stores.bankSync,
      raw: stores.bankTransactions,
      approvals: stores.bankApprovals,
      categories,
      rules: stores.rules,
      ids,
    }),
    approvals: new BankApprovalService({
      gateway: enableBanking,
      directory: new BundledBankDirectory(),
      accounts: stores.accounts,
      approvals: stores.bankApprovals,
      raw: stores.bankTransactions,
      pending: new LocalPendingApprovalStore(`expenspot:${profile}:pending-approval`),
      ids,
    }),
    analytics: new AnalyticsService([
      new ExpensesSource(stores.expenses, categories),
      new ShoppingSource(stores.lines, productCategories),
    ]),
    demo,
    sheetUrl: demo ? undefined : google?.sheetUrl,
    scanning: __GEMINI_DEV_PROXY__ || (google && relayScript) ? 'ready' : relayScript ? 'sign-in' : 'not-configured',
  };
};

const fitKeys = (owner: string) => ({
  routines: `expenspot:fit:${owner}:routine`,
  trainingLog: `expenspot:fit:${owner}:log`,
  weighIns: `expenspot:fit:${owner}:weights`,
  healthProfile: `expenspot:fit:${owner}:profile`,
});
const activeKey = (owner: string) => `expenspot:fit:${owner}:active`;

/** Signing out leaves nothing behind, except what is unfinished or never reached the spreadsheet. */
export const forgetFitOnDevice = (email: string): void => {
  for (const key of Object.values(fitKeys(email))) forgetDeviceCopy(key);
};

/** FitSpot is used in the gym, so it keeps a copy on the device that works without a connection or sign-in. */
const fitServices = (
  stores: Stores,
  { demo, profile, google, lastEmail, ids }: { demo: boolean; profile: string; google?: GoogleData; lastEmail?: string | null; ids: IdGenerator },
): Pick<AppServices, 'training' | 'health' | 'fitSync' | 'fitOffline'> => {
  const owner = google?.email ?? lastEmail;
  const relayScript = import.meta.env.VITE_COMDIRECT_SCRIPT_ID;
  const scale = google && relayScript ? zeppApi(zeppViaAppsScript(google.accessToken, relayScript)) : undefined;
  const services = (s: Pick<Stores, keyof ReturnType<typeof fitKeys>>, active: ActiveWorkoutStore) => ({
    training: new TrainingService({ routines: s.routines, log: s.trainingLog, active }),
    health: new HealthService({ weighIns: s.weighIns, profiles: s.healthProfile, file: zeppCsv, scale, ids }),
  });
  if (owner && (google || Object.values(fitKeys(owner)).every((key) => hasDeviceCopy(key)))) {
    const keys = fitKeys(owner);
    const copies = {
      routines: new DeviceCopyStore(keys.routines, google?.stores.routines),
      trainingLog: new DeviceCopyStore(keys.trainingLog, google?.stores.trainingLog),
      weighIns: new DeviceCopyStore(keys.weighIns, google?.stores.weighIns),
      healthProfile: new DeviceCopyStore(keys.healthProfile, google?.stores.healthProfile),
    };
    const all: SyncedStore[] = Object.values(copies);
    const fitSync: SyncedStore = {
      waiting: () => all.reduce((n, c) => n + c.waiting(), 0),
      sync: async () => {
        for (const c of all) await c.sync();
      },
    };
    return { ...services(copies, new LocalActiveWorkoutStore(activeKey(owner))), fitSync, fitOffline: !google };
  }
  const active = demo ? new InMemoryActiveWorkoutStore() : new LocalActiveWorkoutStore(activeKey(profile));
  return { ...services(stores, active), fitSync: { waiting: () => 0, sync: async () => {} }, fitOffline: false };
};

/** Gemini through the relay when signed in, or the dev proxy in `npm run dev`. */
const receiptParser = (google: GoogleData | undefined, relayScript: string | undefined): ReceiptParser => {
  if (__GEMINI_DEV_PROXY__) return new GeminiReceiptParser(geminiViaDevProxy, shrinkImage);
  if (google && relayScript)
    return new GeminiReceiptParser(geminiViaAppsScript(google.accessToken, relayScript), shrinkImage);
  return {
    parse: async () => {
      throw new ReceiptParserUnavailableError(relayScript ? 'scanSignIn' : 'scanNotSetUp');
    },
  };
};
