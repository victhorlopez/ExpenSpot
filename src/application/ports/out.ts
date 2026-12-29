// Driven ports: interfaces the application needs; adapters implement them.
// Every persisted thing goes through a RecordStore so the backend (localStorage
// today, Google Sheets later) can be swapped in bootstrap/container.ts alone.
import type { BankSyncState } from '../../domain/bankSync';
import type { Category } from '../../domain/category';
import type { CategoryAlert } from '../../domain/categoryAlerts';
import type { CategoryRule } from '../../domain/categoryRules';
import type { Expense } from '../../domain/expense';
import type { ParsedReceipt, ReceiptCorrection, ReceiptLineRecord } from '../../domain/receipt';

/** A flat collection of records with a string id: one sheet tab, one localStorage key. */
export interface RecordStore<T extends { readonly id: string }> {
  list(): Promise<T[]>;
  save(record: T): Promise<void>;
  saveMany(records: T[]): Promise<void>;
  remove(id: string): Promise<void>;
}

export type ExpenseRepository = RecordStore<Expense>;
export type ReceiptLineRepository = RecordStore<ReceiptLineRecord>;
export type ReceiptCorrectionRepository = RecordStore<ReceiptCorrection>;

export interface CategoryRepository {
  list(): Promise<Category[]>;
  /** Saves a user-defined category in the profile. */
  add(category: Category): Promise<void>;
}

export type CustomCategoryRepository = RecordStore<Category>;
export type CategoryRuleRepository = RecordStore<CategoryRule>;
export type CategoryAlertRepository = RecordStore<CategoryAlert>;

export interface ReceiptImageStore {
  /** Stores the image and returns an id usable later to retrieve it. */
  store(image: Blob, fileName: string): Promise<string>;
}

export interface ReceiptParser {
  /** May report progress between 0 and 1 while it works. */
  parse(image: Blob, onProgress?: (fraction: number) => void): Promise<ParsedReceipt>;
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
  /** `${connectorId}:${externalId}` */
  readonly id: string;
  readonly connectorId: string;
  readonly externalId: string;
  readonly date: string;
  readonly amountCents: number;
  readonly currency: string;
  readonly pulledAt: string;
  readonly raw?: Record<string, string | number | boolean>;
}

export type BankSyncRepository = RecordStore<BankSyncState>;
export type BankTransactionRepository = RecordStore<BankTransactionRecord>;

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

export interface ApiPullInput {
  kind: 'api';
  credentials: BankCredentials;
  tan: TanHandler;
  /** Fetch bookings on or after this date (YYYY-MM-DD); older ones are dropped. */
  earliest: string;
  onProgress?: (message: string) => void;
}

export type BankImportInput = { kind: 'file'; file: File } | ApiPullInput;

/** Implemented once per bank. Register new ones in bootstrap/container.ts. */
export interface BankConnector {
  readonly id: string;
  readonly displayName: string;
  /** Which input kinds this connector supports: a CSV file or a live API pull. */
  readonly supports: readonly BankImportInput['kind'][];
  fetchTransactions(input: BankImportInput): Promise<BankTransaction[]>;
}

export interface IdGenerator {
  next(): string;
}
