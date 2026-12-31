// FinanceSpot's composition root: the only place that knows which adapter implements which of its ports.
import { RandomIdGenerator } from '../../shared/adapters/ids/RandomIdGenerator';
import { ComdirectConnector } from '../adapters/comdirect/ComdirectConnector';
import { comdirectViaAppsScript } from '../adapters/comdirect/transports';
import { BundledBankDirectory } from '../adapters/enablebanking/BundledBankDirectory';
import { EnableBankingConnector } from '../adapters/enablebanking/EnableBankingConnector';
import { enableBankingSimulated, enableBankingViaAppsScript } from '../adapters/enablebanking/transports';
import { GeminiReceiptParser } from '../adapters/gemini/GeminiReceiptParser';
import { shrinkImage } from '../adapters/gemini/shrinkImage';
import { geminiViaAppsScript, geminiViaDevProxy } from '../adapters/gemini/transports';
import { IndexedDbPendingScanStore } from '../adapters/local/IndexedDbPendingScanStore';
import { LocalPendingApprovalStore } from '../adapters/local/LocalPendingApprovalStore';
import { InMemoryImageStore } from '../adapters/memory/InMemoryImageStore';
import { InMemoryPendingScanStore } from '../adapters/memory/InMemoryPendingScanStore';
import { StaticCategoryRepository } from '../adapters/memory/StaticCategoryRepository';
import type {
  AccountUseCases,
  AnalyticsUseCases,
  BankApprovalUseCases,
  BankImportUseCases,
  CategoryAlertUseCases,
  CategoryRuleUseCases,
  CategoryUseCases,
  ExpenseUseCases,
  InvestmentUseCases,
  ReceiptUseCases,
} from '../application/ports/in';
import { ReceiptParserUnavailableError, type BankConnector, type ReceiptParser } from '../application/ports/out';
import { AccountService } from '../application/services/AccountService';
import { AnalyticsService } from '../application/services/AnalyticsService';
import { BankApprovalService } from '../application/services/BankApprovalService';
import { BankImportService } from '../application/services/BankImportService';
import { CategoryAlertService } from '../application/services/CategoryAlertService';
import { CategoryRuleService } from '../application/services/CategoryRuleService';
import { CategoryService } from '../application/services/CategoryService';
import { ExpenseService } from '../application/services/ExpenseService';
import { InvestmentService } from '../application/services/InvestmentService';
import { ReceiptService } from '../application/services/ReceiptService';
import { ExpensesSource } from '../application/sources/ExpensesSource';
import { ShoppingSource } from '../application/sources/ShoppingSource';
import { DEFAULT_PRODUCT_CATEGORIES } from '../domain/productCategory';
import type { ExpenseStores } from './stores';

export type ScanAvailability = 'ready' | 'sign-in' | 'not-configured';

export interface ExpenseServices {
  accounts: AccountUseCases;
  expenses: ExpenseUseCases;
  categories: CategoryUseCases;
  receipts: ReceiptUseCases;
  banks: BankImportUseCases;
  approvals: BankApprovalUseCases;
  analytics: AnalyticsUseCases;
  investments: InvestmentUseCases;
  rules: CategoryRuleUseCases;
  alerts: CategoryAlertUseCases;
  /** Whether ticket photos can be read here, or what is missing. */
  scanning: ScanAvailability;
}

export const createExpenseServices = ({
  stores,
  profile,
  demo,
  sheetFile,
  accessToken,
}: {
  stores: ExpenseStores;
  profile: string;
  demo: boolean;
  /** True when working on an exported spreadsheet, in development. */
  sheetFile: boolean;
  /** From the Google sign-in; the relay runs with it. */
  accessToken?: string;
}): ExpenseServices => {
  const categories = new StaticCategoryRepository(undefined, stores.categories);
  const productCategories = new StaticCategoryRepository(DEFAULT_PRODUCT_CATEGORIES);
  const ids = new RandomIdGenerator();
  const expensesSource = new ExpensesSource(stores.expenses, categories);
  const bankConnectors: BankConnector[] = [];
  // Bank pulls and Gemini ticket reading go through the Apps Script relay,
  // which runs with the Google sign-in.
  const relayScript = import.meta.env.VITE_COMDIRECT_SCRIPT_ID;
  if (!demo && accessToken && relayScript)
    bankConnectors.push(new ComdirectConnector(comdirectViaAppsScript(accessToken, relayScript)));
  // The simulator's made-up transactions must never reach a real spreadsheet.
  const simulate = __ENABLE_BANKING_SIMULATOR__ && !demo && !accessToken && !sheetFile;
  const enableBanking =
    !demo && accessToken && relayScript
      ? new EnableBankingConnector(enableBankingViaAppsScript(accessToken, relayScript))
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
    receipts: new ReceiptService({
      parser: receiptParser(accessToken, relayScript),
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
      expensesSource,
      new ShoppingSource(stores.lines, productCategories),
    ]),
    investments: new InvestmentService({ source: expensesSource }),
    scanning: __GEMINI_DEV_PROXY__ || (accessToken && relayScript) ? 'ready' : relayScript ? 'sign-in' : 'not-configured',
  };
};

/** Gemini through the relay when signed in, or the dev proxy in `npm run dev`. */
const receiptParser = (accessToken: string | undefined, relayScript: string | undefined): ReceiptParser => {
  if (__GEMINI_DEV_PROXY__) return new GeminiReceiptParser(geminiViaDevProxy, shrinkImage);
  if (accessToken && relayScript)
    return new GeminiReceiptParser(geminiViaAppsScript(accessToken, relayScript), shrinkImage);
  return {
    parse: async () => {
      throw new ReceiptParserUnavailableError(relayScript ? 'scanSignIn' : 'scanNotSetUp');
    },
  };
};
