import { SharedError } from '../../../shared/domain/appError';
import { ExpenseError } from '../../domain/expenseError';
import { loadCategorizer } from './categorizer';
import { isValidIsoDate, type Expense } from '../../domain/expense';
import { money } from '../../domain/money';
import { isBankExpense } from '../../domain/receiptMatch';
import type { EditExpenseInput, ExpenseUseCases, NewExpenseInput } from '../ports/in';
import type { IdGenerator } from '../../../shared/application/ports';
import type {
  AccountRepository,
  BankTransactionRepository,
  CategoryRepository,
  CategoryRuleRepository,
  ExpenseRepository,
  ReceiptLineRepository,
} from '../ports/out';

/** Accounts to book on, and the records that must follow when an expense is edited or deleted. */
export interface ExpenseAttachments {
  accounts: AccountRepository;
  lines: ReceiptLineRepository;
  bankTransactions: BankTransactionRepository;
}

export class ExpenseService implements ExpenseUseCases {
  constructor(
    private readonly expenses: ExpenseRepository,
    private readonly categoryRepo: CategoryRepository,
    private readonly ids: IdGenerator,
    private readonly rules: CategoryRuleRepository | undefined,
    private readonly attached: ExpenseAttachments,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async list(): Promise<Expense[]> {
    const all = await this.expenses.list();
    return all.sort((a, b) => b.date.localeCompare(a.date));
  }

  categories() {
    return this.categoryRepo.list();
  }

  async add(input: NewExpenseInput): Promise<Expense> {
    validate(input);
    if (input.accountId) await this.checkAccount(input.accountId);
    const pick = await loadCategorizer({ categories: this.categoryRepo, rules: this.rules });
    const history = input.categoryId ? [] : await this.expenses.list();
    const expense: Expense = {
      id: this.ids.next(),
      date: input.date,
      description: input.description.trim(),
      merchant: input.merchant?.trim() || undefined,
      amount: money(input.amountCents, input.currency),
      categoryId:
        input.categoryId ?? pick({ description: input.description, merchant: input.merchant }, history),
      source: 'manual',
      accountId: input.accountId || undefined,
    };
    await this.expenses.save(expense);
    return expense;
  }

  async classify(expenseId: string, categoryId: string): Promise<Expense> {
    const found = await this.find(expenseId);
    await this.checkCategory(categoryId);
    const updated = { ...found, categoryId };
    await this.expenses.save(updated);
    return updated;
  }

  async update(expenseId: string, input: EditExpenseInput): Promise<Expense> {
    validate(input);
    if (input.amountCents === 0) throw new ExpenseError('amountZero');
    const found = await this.find(expenseId);
    if (isBankExpense(found) && (input.date !== found.date || input.amountCents !== found.amount.cents))
      throw new ExpenseError('bankDateAmount');
    await this.checkCategory(input.categoryId);
    const accountId = input.accountId === undefined ? found.accountId : input.accountId || undefined;
    if (accountId !== found.accountId) {
      if (found.source !== 'manual') throw new ExpenseError('accountNotManual');
      if (accountId) await this.checkAccount(accountId);
    }
    const updated: Expense = {
      ...found,
      date: input.date,
      description: input.description.trim(),
      merchant: input.merchant?.trim() || undefined,
      amount: money(input.amountCents, found.amount.currency),
      categoryId: input.categoryId,
      accountId,
    };
    await this.expenses.save(updated);
    // The Shopping dashboard reads date and store from the lines. A linked bank booking has
    // its own date and payee, which say nothing about the ticket.
    if (!isBankExpense(updated)) {
      const lines = await this.linesOf(expenseId);
      const merchant = updated.merchant;
      if (lines.length)
        await this.attached.lines.saveMany(
          lines.map((l) => ({ ...l, date: updated.date, merchant: merchant ?? l.merchant })),
        );
    }
    return updated;
  }

  async remove(expenseId: string): Promise<void> {
    const found = await this.find(expenseId);
    // First, so a failure further on can't let the next pull bring it back.
    if (isBankExpense(found) && found.externalId) await this.dismiss(found, found.externalId);
    const lines = await this.linesOf(expenseId);
    if (lines.length) await this.attached.lines.removeMany(lines.map((l) => l.id));
    await this.expenses.remove(expenseId);
  }

  private async dismiss(e: Expense, externalId: string): Promise<void> {
    const connectorId = e.source.slice('bank:'.length);
    const now = this.now().toISOString();
    const pulled = (await this.attached.bankTransactions.list()).find(
      (t) => t.connectorId === connectorId && t.accountId === e.accountId && String(t.externalId) === String(externalId),
    ) ?? {
      id: [connectorId, e.accountId, externalId].filter(Boolean).join(':'),
      connectorId,
      accountId: e.accountId,
      externalId,
      date: e.date,
      amountCents: e.amount.cents,
      currency: e.amount.currency,
      pulledAt: now,
    };
    await this.attached.bankTransactions.save({ ...pulled, dismissedAt: now });
  }

  private async linesOf(expenseId: string) {
    return (await this.attached.lines.list()).filter((l) => l.expenseId === expenseId);
  }

  private async find(id: string): Promise<Expense> {
    const found = (await this.expenses.list()).find((e) => e.id === id);
    if (!found) throw new ExpenseError('expenseNotFound', { id });
    return found;
  }

  private async checkAccount(id: string): Promise<void> {
    if (!(await this.attached.accounts.list()).some((a) => a.id === id)) throw new ExpenseError('accountUnknown', { id });
  }

  private async checkCategory(id: string): Promise<void> {
    if (!(await this.categoryRepo.list()).some((c) => c.id === id)) throw new ExpenseError('categoryUnknown', { id });
  }
}

const validate = (input: { date: string; description: string }) => {
  if (!isValidIsoDate(input.date)) throw new SharedError('dateInvalid', { date: input.date });
  if (!input.description.trim()) throw new ExpenseError('descriptionRequired');
};
