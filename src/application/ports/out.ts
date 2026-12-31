// Driven ports: interfaces the application needs; adapters implement them.
// Every persisted thing goes through a RecordStore so the backend (localStorage
// today, Google Sheets later) can be swapped in bootstrap/container.ts alone.
import type { Account, AccountType, BankRef } from '../../domain/account';
import { AppError, type ErrorCode, type ErrorParams } from '../../domain/appError';
import type { BankApproval, BankSyncState } from '../../domain/bankSync';
import type { Category } from '../../domain/category';
import type { CategoryAlert } from '../../domain/categoryAlerts';
import type { CategoryRule } from '../../domain/categoryRules';
import type { Expense } from '../../domain/expense';
import type { PendingScan } from '../../domain/pendingScan';
import type { ParsedReceipt, ReceiptCorrection, ReceiptLineRecord } from '../../domain/receipt';
import type { HealthProfile, WeighIn } from '../../domain/health';
import type { ActiveWorkout, Routine, TrainingSession } from '../../domain/training';

/** A flat collection of records with a string id: one sheet tab, one localStorage key. */
export interface RecordStore<T extends { readonly id: string }> {
  list(): Promise<T[]>;
  save(record: T): Promise<void>;
  saveMany(records: T[]): Promise<void>;
  remove(id: string): Promise<void>;
  /** One write for many removals (a whole ticket's lines). */
  removeMany(ids: readonly string[]): Promise<void>;
}

export type AccountRepository = RecordStore<Account>;
export type ExpenseRepository = RecordStore<Expense>;
export type ReceiptLineRepository = RecordStore<ReceiptLineRecord>;
export type ReceiptCorrectionRepository = RecordStore<ReceiptCorrection>;

export interface CategoryRepository {
  list(): Promise<Category[]>;
  /** Saves a user-defined category in the profile, or the user's changes to a built-in one. */
  save(category: Category): Promise<void>;
  /** Removes a user-defined category. */
  remove(id: string): Promise<void>;
}

export type CustomCategoryRepository = RecordStore<Category>;
export type CategoryRuleRepository = RecordStore<CategoryRule>;
export type CategoryAlertRepository = RecordStore<CategoryAlert>;
export type RoutineRepository = RecordStore<Routine>;
export type TrainingLogRepository = RecordStore<TrainingSession>;

export type WeighInRepository = RecordStore<WeighIn>;
export type HealthProfileRepository = RecordStore<HealthProfile>;

/** Reads weigh-ins from the text of a file another app exported. */
export interface WeighInFileReader {
  read(file: string): { weighIns: WeighIn[]; /** Rows without a usable weight. */ skipped: number };
}

/** Weigh-ins straight from where the scale keeps them. */
export interface ScaleRecords {
  /** All from this time on, in epoch milliseconds. */
  since(from: number): Promise<WeighIn[]>;
}

/** The workout being done, on this device only. */
export interface ActiveWorkoutStore {
  get(): ActiveWorkout | undefined;
  /** undefined forgets it. */
  set(active: ActiveWorkout | undefined): void;
}

/** A store that can be used offline: changes wait on the device until they can be sent. */
export interface SyncedStore {
  /** Changes on this device that were not sent yet. */
  waiting(): number;
  /** Sends them and brings the copy up to date; what cannot be sent now stays waiting. */
  sync(): Promise<void>;
}

export interface ReceiptImageStore {
  /** Stores the image and returns an id usable later to retrieve it. */
  store(image: Blob, fileName: string): Promise<string>;
}

export interface ReceiptParser {
  /**
   * Reads the ticket. When categories are given, the parser may set each line's
   * productCategoryId to one of their ids.
   */
  parse(image: Blob, categories: readonly Pick<Category, 'id' | 'name'>[]): Promise<ParsedReceipt>;
}

/**
 * Thrown by a ReceiptParser when the failure is temporary (offline, service busy,
 * quota used up), so the photo is worth keeping and retrying later.
 */
export class ReceiptParserUnavailableError extends AppError {
  constructor(code: ErrorCode, params?: ErrorParams) {
    super(code, params);
    this.name = 'ReceiptParserUnavailableError';
  }
}

/** Ticket photos waiting to be read, kept on this device only. */
export interface PendingScanStore {
  list(): Promise<PendingScan[]>;
  add(scan: PendingScan, image: Blob): Promise<void>;
  image(id: string): Promise<Blob | undefined>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

/** A transaction as delivered by any bank, before classification. */
export interface BankTransaction {
  externalId: string;
  date: string;
  description: string;
  merchant?: string;
  amountCents: number;
  currency: string;
  /** The bank's own fields, kept in the BankTransactions tab for audit and re-import. */
  raw?: Record<string, string | number | boolean>;
}

/** One pulled transaction as stored in the BankTransactions tab. */
export interface BankTransactionRecord {
  /** `${connectorId}:${accountId}:${externalId}`; without the account in records from before accounts existed. */
  readonly id: string;
  readonly connectorId: string;
  readonly accountId?: string;
  readonly externalId: string;
  readonly date: string;
  readonly amountCents: number;
  readonly currency: string;
  readonly pulledAt: string;
  /** Set when the user deleted the transaction, so later pulls don't bring it back. */
  readonly dismissedAt?: string;
  readonly raw?: Record<string, string | number | boolean>;
}

export type BankSyncRepository = RecordStore<BankSyncState>;
export type BankTransactionRepository = RecordStore<BankTransactionRecord>;
export type BankApprovalRepository = RecordStore<BankApproval>;

/** Login data typed (or autofilled by a password manager) for one pull; never stored. */
export interface BankCredentials {
  username: string;
  password: string;
  clientId: string;
  clientSecret: string;
}

/** A second-factor request the user must answer during login. */
export type TanChallenge =
  | { kind: 'push' } // approve in the bank's app, then confirm
  | { kind: 'photo'; image: string } // data: URL of the photoTAN graphic
  | { kind: 'sms' };

/** Resolves with the TAN typed by the user (or undefined for push approval); rejects if cancelled. */
export type TanHandler = (challenge: TanChallenge) => Promise<string | undefined>;

/** How far a pull has got. */
export type PullProgress =
  | { step: 'login' }
  | { step: 'tan' }
  | { step: 'account'; type: AccountType }
  | { step: 'fetching'; count: number };

/** A pull that logs in to the bank each time. */
export interface ApiPullInput {
  kind: 'api';
  /** Which of the accounts behind this login to read. */
  accountType: AccountType;
  credentials: BankCredentials;
  tan: TanHandler;
  /** Fetch bookings on or after this date (YYYY-MM-DD); older ones are dropped. */
  earliest: string;
  onProgress?: (progress: PullProgress) => void;
}

/** A pull with an approval the user gave earlier. */
export interface ApprovalPullInput {
  kind: 'approval';
  sessionId: string;
  /** Which of the approved accounts to read (Account.bankAccount). */
  bankAccount: string;
  /** Fetch bookings on or after this date (YYYY-MM-DD); older ones are dropped. */
  earliest: string;
  onProgress?: (progress: PullProgress) => void;
}

export type BankImportInput = { kind: 'file'; file: File } | ApiPullInput | ApprovalPullInput;

/** Implemented once per connection. Register new ones in bootstrap/container.ts. */
export interface BankConnector {
  readonly id: string;
  readonly displayName: string;
  /** Which input kinds this connector supports: a CSV file, or a pull with a login or with an approval. */
  readonly supports: readonly BankImportInput['kind'][];
  fetchTransactions(input: BankImportInput): Promise<BankTransaction[]>;
}

/** An account the user approved, to choose from. */
export interface ApprovedAccount {
  /** The same in every later approval; saved as Account.bankAccount. */
  readonly id: string;
  readonly name: string;
  readonly iban?: string;
  readonly currency?: string;
}

/** Asking for, and using, the user's approval at their bank. */
export interface BankApprovalGateway {
  /** Whether the relay has the key it needs. */
  ready(): Promise<boolean>;
  /** Returns the page where the user approves. It leads back to redirectUrl with a code and the state. */
  start(request: { bank: BankRef; state: string; redirectUrl: string; validUntil: string; language: string }): Promise<string>;
  finish(code: string): Promise<{ sessionId: string; validUntil: string; accounts: ApprovedAccount[] }>;
  accounts(sessionId: string): Promise<ApprovedAccount[]>;
}

export interface BankInfo extends BankRef {
  /** Longest approval the bank gives, in days. */
  readonly maxDays: number;
}

/** The banks Enable Banking can reach. */
export interface BankDirectory {
  list(): Promise<BankInfo[]>;
}

/** An approval the user is giving at their bank right now. Kept on this device: they leave the page for it. */
export interface PendingApproval {
  readonly state: string;
  readonly accountId: string;
}
export interface PendingApprovalStore {
  save(pending: PendingApproval): void;
  /** Returns it and forgets it: each approval can be used once. */
  take(): PendingApproval | undefined;
}

export interface IdGenerator {
  next(): string;
}
