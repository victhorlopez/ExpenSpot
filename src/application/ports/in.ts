// Driving ports: use cases offered to the outside world (UI, tests, ...).
import type { HealthProfile, WeighIn } from '../../domain/health';
import type { ActiveWorkout, Frequency, Routine, TrainingSession } from '../../domain/training';
import type { Split } from '../../domain/trainingTemplates';
import type { Account, AccountInput } from '../../domain/account';
import type { Analytics } from '../../domain/analytics';
import type { Category, CategoryInput } from '../../domain/category';
import type { AlertPeriod, AlertStatus, CategoryAlert } from '../../domain/categoryAlerts';
import type { BackfillChange, BackfillScope, CategoryRule, RuleField, RuleMatch } from '../../domain/categoryRules';
import type { Expense } from '../../domain/expense';
import type { Period } from '../../domain/period';
import type { PendingScan } from '../../domain/pendingScan';
import type { ParsedReceipt, ReceiptLineRecord } from '../../domain/receipt';
import type { MatchResult } from '../../domain/receiptMatch';
import type { ApprovedAccount, BankCredentials, BankImportInput, BankInfo, PullProgress, TanHandler } from './out';

export interface NewExpenseInput {
  date: string;
  description: string;
  merchant?: string;
  amountCents: number;
  currency?: string;
  /** If omitted the expense is auto-classified. */
  categoryId?: string;
  accountId?: string;
}

export interface EditExpenseInput {
  date: string;
  description: string;
  merchant?: string;
  amountCents: number;
  categoryId: string;
  /** Only for transactions added by hand; '' for no account, left out to keep the current one. */
  accountId?: string;
}

export interface ExpenseUseCases {
  list(): Promise<Expense[]>;
  add(input: NewExpenseInput): Promise<Expense>;
  classify(expenseId: string, categoryId: string): Promise<Expense>;
  /** Bank transactions keep the bank's date and amount. A ticket's lines follow its date and store. */
  update(expenseId: string, input: EditExpenseInput): Promise<Expense>;
  /** Deletes it with its ticket lines. A deleted bank transaction is not pulled again. */
  remove(expenseId: string): Promise<void>;
  categories(): Promise<Category[]>;
}

/** How much points at a category. */
export interface CategoryUsage {
  readonly expenses: number;
  readonly rules: number;
  readonly budgets: number;
}

/** Everything else refers to a category by its id, so edits apply everywhere at once. */
export interface CategoryUseCases {
  /** Creates a custom category; keywords (comma-separated) drive auto-classification. */
  add(input: CategoryInput): Promise<Category>;
  update(id: string, input: CategoryInput): Promise<Category>;
  usage(): Promise<ReadonlyMap<string, CategoryUsage>>;
  /**
   * Deletes a custom category. Its transactions and rules move to another category
   * (rules are deleted when that is Uncategorized); its budgets are deleted.
   */
  remove(id: string, moveTo?: string): Promise<void>;
}

export interface AccountUsage {
  readonly expenses: number;
  /** Holds transactions from the bank, so it cannot be deleted. */
  readonly pulled: boolean;
  readonly lastPulledAt?: string;
}

export interface AccountUseCases {
  list(): Promise<Account[]>;
  /** A bank's first Girokonto takes over the transactions pulled before accounts existed. */
  add(input: AccountInput): Promise<Account>;
  /** The bank and connection are fixed once the account has transactions. */
  update(id: string, input: AccountInput): Promise<Account>;
  usage(): Promise<ReadonlyMap<string, AccountUsage>>;
  /** Its transactions move to another account, or to none. Refused when it holds bank transactions. */
  remove(id: string, moveTo?: string): Promise<void>;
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

/** Budgets: spending limits per category or for all spending, and how this week/month compares to them. */
export interface CategoryAlertUseCases {
  list(): Promise<CategoryAlert[]>;
  /** Every alert evaluated for the current period, most urgent first. */
  status(): Promise<AlertStatus[]>;
  save(input: NewAlertInput): Promise<CategoryAlert>;
  remove(id: string): Promise<void>;
}

export interface LinkCandidate {
  readonly booking: Expense;
  /** Same amount as the ticket: almost certainly the payment for it. */
  readonly sameAmount: boolean;
  /** Booking minus ticket: negative when the bank took more than the ticket says. */
  readonly differenceCents: number;
}

export interface ConfirmOptions {
  /** Category for the ticket's own expense; auto-classified when omitted. */
  categoryId?: string;
  /** Attach the lines to this bank booking instead of creating an expense. */
  linkTo?: string;
}

export interface ReceiptUseCases {
  /** Reads a photo and pre-fills categories; nothing is saved until confirm(). */
  scan(image: Blob): Promise<ParsedReceipt>;
  /** Saves the ticket as one expense plus one record per line, and learns from edits. */
  /** `image` is undefined for a ticket typed in by hand. */
  confirm(image: Blob | undefined, receipt: ParsedReceipt, options?: ConfirmOptions): Promise<Expense>;
  /** The bank booking this ticket was probably paid with, among those not linked yet. */
  findBooking(receipt: ParsedReceipt): Promise<MatchResult<Expense>>;
  /** The expense each saved ticket belongs to: a bank booking when linked, else its own. */
  ticketExpenses(): Promise<Expense[]>;
  /**
   * Unlinked bank payments in a month (YYYY-MM) to link a ticket to by hand:
   * same amount first, then the closest amounts; ties go to the store's name, then the nearest date.
   */
  linkCandidates(ticketExpenseId: string, month: string): Promise<LinkCandidate[]>;
  /** Moves a ticket's lines onto a bank booking and removes the ticket's own expense. */
  link(ticketExpenseId: string, bookingId: string): Promise<Expense>;
  /** Splits a ticket off its bank booking again, as its own receipt expense. */
  unlink(bookingId: string): Promise<Expense>;
  /** Fixes the purchase date of a saved ticket (its lines, and its own expense when not linked). */
  setTicketDate(expenseId: string, date: string): Promise<void>;
  /** Deletes a saved ticket's lines; its own expense too, but never a bank booking it is linked to. */
  deleteTicket(expenseId: string): Promise<void>;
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
  /** Of the imported, how many were paired with a ticket already saved (counted once). */
  matchedTickets: number;
}

export interface BankSyncStatus {
  accountId: string;
  accountName: string;
  /** 'login' asks for bank credentials at each pull; 'approval' uses one given earlier. */
  method: 'login' | 'approval';
  /** With an approval: whether it can be used now. 'none' until the account has been connected. */
  approval?: 'none' | 'valid' | 'expired';
  approvedUntil?: string;
  lastPulledAt?: string;
  /** Whole days since the last pull; null if never pulled. */
  ageDays: number | null;
  /** True when the user should be prompted to pull. */
  stale: boolean;
}

export interface BankImportUseCases {
  connectors(): { id: string; displayName: string; supports: readonly BankImportInput['kind'][] }[];
  import(accountId: string, input: { kind: 'file'; file: File }): Promise<ImportResult>;
  status(accountId: string): Promise<BankSyncStatus>;
  /** One per account that can be pulled here. */
  statuses(): Promise<BankSyncStatus[]>;
  /**
   * Pulls an account's new transactions over the bank's API. Only one pull runs at a time.
   * daysBack re-reads that much history instead of continuing from the last booking.
   */
  pull(
    accountId: string,
    credentials: BankCredentials,
    tan: TanHandler,
    onProgress?: (progress: PullProgress) => void,
    daysBack?: number,
  ): Promise<ImportResult>;
  /** The same for an account the user approved earlier. */
  pullApproved(accountId: string, onProgress?: (progress: PullProgress) => void, daysBack?: number): Promise<ImportResult>;
}

/** What the bank sends the user back with. */
export interface ApprovalReturn {
  state: string;
  code?: string;
  error?: string;
}

export interface BankAccountChoice extends ApprovedAccount {
  /** Why it cannot be chosen: linked to another account, or not in euros. */
  readonly problem?: 'taken' | 'currency';
}

export interface BankApprovalUseCases {
  /** Whether this build can reach Enable Banking at all (signed in, with a relay). */
  available(): boolean;
  /** Whether it is also set up in the relay. */
  ready(): Promise<boolean>;
  /** Every bank that can be connected. */
  banks(): Promise<BankInfo[]>;
  /**
   * Starts connecting an account: either the page where the user approves, or, when the
   * bank is approved already, its accounts to choose from. `again` always asks the bank.
   */
  connect(
    accountId: string,
    page: { redirectUrl: string; language: string },
    again?: boolean,
  ): Promise<{ kind: 'redirect'; url: string } | { kind: 'choose'; choices: BankAccountChoice[] }>;
  /** Back from the bank. No choices when the account was only reconnected. */
  finish(back: ApprovalReturn): Promise<{ accountId: string; choices?: BankAccountChoice[] }>;
  choose(accountId: string, bankAccount: string): Promise<void>;
}

export interface SourceInfo {
  readonly id: string;
  /** English; the UI translates it by id. */
  readonly title: string;
  /** What one item is. */
  readonly itemNoun: 'transaction' | 'product';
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
  /** The source's held-apart category, when it has one and it was ever used. */
  readonly heldApart?: HeldApartSummary;
}

export interface HeldApartSummary {
  readonly label: string;
  /** Paid minus refunded, from the start up to the end of the period. */
  readonly outstandingCents: number;
  /** Within the period: paid (positive lines) and refunded (negative lines, as a positive number). */
  readonly paidCents: number;
  readonly refundedCents: number;
}

export interface AnalyticsUseCases {
  sources(): SourceInfo[];
  dashboard(sourceId: string, period: Period): Promise<DashboardModel>;
}

export interface NewRoutineInput extends Frequency {
  readonly split: Split;
  readonly startDate: string;
}

/** FitSpot's training: the routine that fills the calendar, and what was done. */
export interface TrainingUseCases {
  routine(): Promise<Routine | undefined>;
  /** Makes a routine from a split, in place of the one there is. */
  create(input: NewRoutineInput): Promise<Routine>;
  save(routine: Routine): Promise<Routine>;
  /** The log of what was done stays. */
  remove(): Promise<void>;
  /** Rests on a training day, moving the rest of the routine by one day, or undoes that. */
  setExtraRest(date: string, rest: boolean): Promise<void>;
  /** Leaves the workouts of these days out, or takes that back. The other days stay as they are. */
  setSkipped(dates: readonly string[], skipped: boolean): Promise<void>;
  /** Does a missed workout on a later day; everything after it moves along. */
  moveWorkout(from: string, to: string): Promise<void>;
  sessions(): Promise<TrainingSession[]>;
  removeSession(date: string): Promise<void>;

  /** The workout being done, if any. It and its changes are kept on the device. */
  active(): ActiveWorkout | undefined;
  /** Starts the workout of a day, or opens what was saved for it to change it. */
  start(date: string): Promise<ActiveWorkout>;
  change(active: ActiveWorkout): void;
  /** Saves it as done, in place of what was saved for that day. */
  finish(): Promise<void>;
  discard(): void;
}

export interface WeighInInput {
  /** Set to change an existing one. */
  readonly id?: string;
  readonly time: string;
  readonly kg: number;
  readonly fatPct?: number;
}

export interface WeighInPreview {
  readonly fresh: readonly WeighIn[];
  /** Already here from an earlier import, or deleted since. */
  readonly known: number;
  /** Rows that are not a person's weight. */
  readonly skipped: number;
}

/** FitSpot's health: weigh-ins, and the height and goal they are compared with. */
export interface HealthUseCases {
  /** Newest first. */
  weighIns(): Promise<WeighIn[]>;
  save(input: WeighInInput): Promise<void>;
  remove(id: string): Promise<void>;
  /** Reads Zepp Life's export without saving anything. */
  preview(file: string): Promise<WeighInPreview>;
  import(weighIns: readonly WeighIn[]): Promise<void>;
  /** Whether `pull` works here: it needs the Google sign-in and the relay. */
  readonly canPull: boolean;
  /** Fetches the new weigh-ins from Zepp Life and says how many there were. */
  pull(): Promise<number>;
  profile(): Promise<HealthProfile>;
  saveProfile(profile: Pick<HealthProfile, 'heightCm' | 'goalKg'>): Promise<void>;
}
