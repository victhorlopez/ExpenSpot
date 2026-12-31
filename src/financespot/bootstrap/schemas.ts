// What a row in each of FinanceSpot's tabs must look like. The compiler checks them against the records.
import { anything, date, form, group, id, number, option, optional, text, time, words, type Schema } from '../../shared/domain/schema';
import type { BankTransactionRecord } from '../application/ports/out';
import type { Account } from '../domain/account';
import type { BankApproval, BankSyncState } from '../domain/bankSync';
import type { Category } from '../domain/category';
import type { CategoryAlert } from '../domain/categoryAlerts';
import type { CategoryRule } from '../domain/categoryRules';
import type { Expense } from '../domain/expense';
import type { ReceiptCorrection, ReceiptLineRecord } from '../domain/receipt';

export const ACCOUNT: Schema<Account> = {
  id: id(),
  name: text(),
  bankId: optional(text()),
  connection: optional(option(['comdirect', 'enablebanking'])),
  type: optional(option(['giro', 'savings'])),
  bankAccount: optional(text()),
};

export const EXPENSE: Schema<Expense> = {
  id: id(),
  date: date(),
  description: text(),
  merchant: optional(text()),
  amount: group({ cents: number(), currency: text() }),
  categoryId: text(),
  source: form(/^(manual|receipt|bank:.*)$/),
  accountId: optional(text()),
  externalId: optional(text()),
  receiptImageId: optional(text()),
};

export const RECEIPT_LINE: Schema<ReceiptLineRecord> = {
  id: id(),
  expenseId: id(),
  date: date(),
  merchant: text(),
  lineNo: number(),
  description: text(),
  amountCents: number(),
  currency: text(),
  quantity: optional(number()),
  productCategoryId: text(),
  ocrText: optional(text()),
};

export const RECEIPT_CORRECTION: Schema<ReceiptCorrection> = {
  id: id(),
  merchant: text(),
  ocrText: text(),
  description: text(),
  productCategoryId: text(),
};

export const BANK_SYNC: Schema<BankSyncState> = { id: id(), lastPulledAt: optional(time()), lastBookingDate: optional(date()) };

export const BANK_TRANSACTION: Schema<BankTransactionRecord> = {
  id: id(),
  connectorId: text(),
  accountId: optional(text()),
  externalId: text(),
  date: date(),
  amountCents: number(),
  currency: text(),
  pulledAt: text(),
  dismissedAt: optional(text()),
  raw: anything(),
};

export const BANK_APPROVAL: Schema<BankApproval> = { id: id(), sessionId: id(), validUntil: time() };

export const CATEGORY: Schema<Category> = {
  id: id(),
  name: text(),
  keywords: words(),
  kind: optional(option(['spend', 'income', 'transfer'])),
};

export const CATEGORY_RULE: Schema<CategoryRule> = {
  id: id(),
  categoryId: id(),
  match: option(['contains', 'startsWith', 'equals', 'regex']),
  pattern: text(),
  field: option(['any', 'description', 'merchant']),
  priority: number(),
  createdAt: text(),
};

export const CATEGORY_ALERT: Schema<CategoryAlert> = {
  id: id(),
  categoryId: id(),
  period: option(['week', 'month']),
  limitCents: number(),
  warnAt: number(),
  createdAt: text(),
};
