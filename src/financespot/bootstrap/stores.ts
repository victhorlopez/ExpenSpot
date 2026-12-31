import { InMemoryRecordStore } from '../../shared/adapters/memory/InMemoryRecordStore';
import type { OpenStore } from '../../shared/bootstrap/stores';
import type {
  AccountRepository,
  BankApprovalRepository,
  BankSyncRepository,
  BankTransactionRepository,
  CategoryAlertRepository,
  CategoryRuleRepository,
  CustomCategoryRepository,
  ExpenseRepository,
  ReceiptCorrectionRepository,
  ReceiptLineRepository,
} from '../application/ports/out';
import { demoData } from './demoData';

export interface ExpenseStores {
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
}

/** People's data is saved under these names: never rename them. */
export const EXPENSE_PLACES = {
  accounts: { tab: 'Accounts', local: 'accounts' },
  expenses: { tab: 'Expenses', local: 'expenses' },
  lines: { tab: 'ReceiptLines', local: 'receipt-lines' },
  corrections: { tab: 'ReceiptCorrections', local: 'receipt-corrections' },
  bankSync: { tab: 'BankSync', local: 'bank-sync' },
  bankTransactions: { tab: 'BankTransactions', local: 'bank-transactions' },
  bankApprovals: { tab: 'BankApprovals', local: 'bank-approvals' },
  categories: { tab: 'Categories', local: 'categories' },
  rules: { tab: 'CategoryRules', local: 'category-rules' },
  alerts: { tab: 'CategoryAlerts', local: 'category-alerts' },
} as const;

export const openExpenseStores = (open: OpenStore): ExpenseStores => ({
  accounts: open(EXPENSE_PLACES.accounts),
  expenses: open(EXPENSE_PLACES.expenses),
  lines: open(EXPENSE_PLACES.lines),
  corrections: open(EXPENSE_PLACES.corrections),
  bankSync: open(EXPENSE_PLACES.bankSync),
  bankTransactions: open(EXPENSE_PLACES.bankTransactions),
  bankApprovals: open(EXPENSE_PLACES.bankApprovals),
  categories: open(EXPENSE_PLACES.categories),
  rules: open(EXPENSE_PLACES.rules),
  alerts: open(EXPENSE_PLACES.alerts),
});

export const demoExpenseStores = (): ExpenseStores => {
  const { accounts, expenses, lines, alerts } = demoData(new Date());
  return {
    ...openExpenseStores(() => new InMemoryRecordStore()),
    accounts: new InMemoryRecordStore(accounts),
    expenses: new InMemoryRecordStore(expenses),
    lines: new InMemoryRecordStore(lines),
    alerts: new InMemoryRecordStore(alerts),
  };
};
