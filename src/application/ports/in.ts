// Driving ports: use cases offered to the outside world (UI, tests, ...).
import type { Analytics } from '../../domain/analytics';
import type { Category } from '../../domain/category';
import type { AlertPeriod, AlertStatus, CategoryAlert } from '../../domain/categoryAlerts';
import type { BackfillChange, BackfillScope, CategoryRule, RuleField, RuleMatch } from '../../domain/categoryRules';
import type { Expense } from '../../domain/expense';
import type { Period } from '../../domain/period';
import type { PendingScan } from '../../domain/pendingScan';
import type { ParsedReceipt, ReceiptLineRecord } from '../../domain/receipt';
import type { BankCredentials, BankImportInput, TanHandler } from './out';

export interface NewExpenseInput {
  date: string;
  description: string;
  merchant?: string;
  amountCents: number;
  currency?: string;
  /** If omitted the expense is auto-classified. */
  categoryId?: string;
}

export interface ExpenseUseCases {
  list(): Promise<Expense[]>;
  add(input: NewExpenseInput): Promise<Expense>;
  classify(expenseId: string, categoryId: string): Promise<Expense>;
  categories(): Promise<Category[]>;
  /** Creates a custom category; keywords (comma-separated) drive auto-classification. */
  addCategory(name: string, keywords?: string): Promise<Category>;
}

export interface NewRuleInput {
  categoryId: string;
  match: RuleMatch;
  pattern: string;
  field?: RuleField;
}

/** Text rules that pick a category for new transactions, and backfilling existing ones. */
export interface CategoryRuleUseCases {
  list(): Promise<CategoryRule[]>;
  add(input: NewRuleInput): Promise<CategoryRule>;
  remove(id: string): Promise<void>;
  move(id: string, direction: 'up' | 'down'): Promise<void>;
  matches(input: Pick<NewRuleInput, 'match' | 'pattern' | 'field'>): Promise<Expense[]>;
  previewBackfill(scope: BackfillScope): Promise<BackfillChange[]>;
  /** Applies previewBackfill's changes; returns how many expenses changed. */
  backfill(scope: BackfillScope): Promise<number>;
}

export interface NewAlertInput {
  /** Given to update an existing alert. */
  id?: string;
  categoryId: string;
  period: AlertPeriod;
  limitCents: number;
  /** Fraction of the limit at which to warn; defaults to 0.8. */
  warnAt?: number;
}

/** Spending limits per category and how this week/month compares to them. */
export interface CategoryAlertUseCases {
  list(): Promise<CategoryAlert[]>;
  /** Every alert evaluated for the current period, most urgent first. */
  status(): Promise<AlertStatus[]>;
  save(input: NewAlertInput): Promise<CategoryAlert>;
  remove(id: string): Promise<void>;
}

export interface ReceiptUseCases {
  /** Reads a photo and pre-fills categories; nothing is saved until confirm(). */
  scan(image: Blob): Promise<ParsedReceipt>;
  /** Saves the ticket as one expense plus one record per line, and learns from edits. */
  confirm(image: Blob, receipt: ParsedReceipt, categoryId?: string): Promise<Expense>;
  lines(expenseId?: string): Promise<ReceiptLineRecord[]>;
  recategorizeLine(lineId: string, productCategoryId: string): Promise<ReceiptLineRecord>;
  productCategories(): Promise<Category[]>;

  /** Keeps a photo on this device to read later. Throws when the queue is full. */
  queueScan(image: Blob, reason?: string): Promise<PendingScan>;
  /** Photos waiting to be read, newest first; drops those past the age limit. */
  pendingScans(): Promise<PendingScan[]>;
  pendingImage(id: string): Promise<Blob | undefined>;
  removePendingScan(id: string): Promise<void>;
  clearPendingScans(): Promise<void>;
}

export interface ImportResult {
  imported: number;
  skippedDuplicates: number;
}

export interface BankSyncStatus {
  connectorId: string;
  displayName: string;
  lastPulledAt?: string;
  /** Whole days since the last pull; null if never pulled. */
  ageDays: number | null;
  /** True when the user should be prompted to pull. */
  stale: boolean;
}

export interface BankImportUseCases {
  connectors(): { id: string; displayName: string; supports: readonly BankImportInput['kind'][] }[];
  import(connectorId: string, input: { kind: 'file'; file: File }): Promise<ImportResult>;
  status(connectorId: string): Promise<BankSyncStatus>;
  /** Pulls new transactions over the bank's API. Only one pull runs at a time. */
  pull(
    connectorId: string,
    credentials: BankCredentials,
    tan: TanHandler,
    onProgress?: (message: string) => void,
  ): Promise<ImportResult>;
}

export interface SourceInfo {
  readonly id: string;
  readonly title: string;
  /** Noun for one item ("transaction", "product"). */
  readonly itemNoun: string;
  /** Whether the source can contain income (shows income/net figures). */
  readonly hasIncome: boolean;
}

/** Everything one dashboard renders. The page draws only what is in here. */
export interface DashboardModel extends Analytics {
  readonly source: SourceInfo;
  readonly period: Period;
  /** Spending categories in fixed order: a category keeps its colour whatever the period. */
  readonly categories: readonly Category[];
  /** Whether the source has any data at all (to tell "empty period" from "no data yet"). */
  readonly hasAnyData: boolean;
}

export interface AnalyticsUseCases {
  sources(): SourceInfo[];
  dashboard(sourceId: string, period: Period): Promise<DashboardModel>;
}
