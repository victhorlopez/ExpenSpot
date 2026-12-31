import { connectionOf, makeAccount, type Account, type AccountInput } from '../../domain/account';
import { ExpenseError } from '../../domain/expenseError';
import { isBankExpense } from '../../domain/receiptMatch';
import type { AccountUsage, AccountUseCases } from '../ports/in';
import type { IdGenerator } from '../../../shared/application/ports';
import type { AccountRepository, BankSyncRepository, BankTransactionRepository, ExpenseRepository } from '../ports/out';
import { adoptUnassigned } from './adoptUnassigned';

export class AccountService implements AccountUseCases {
  constructor(
    private readonly d: {
      accounts: AccountRepository;
      expenses: ExpenseRepository;
      sync: BankSyncRepository;
      raw: BankTransactionRepository;
      ids: IdGenerator;
    },
  ) {}

  list(): Promise<Account[]> {
    return this.d.accounts.list();
  }

  async add(input: AccountInput): Promise<Account> {
    const account = makeAccount(this.d.ids.next(), input, await this.list());
    await this.d.accounts.save(account);
    await adoptUnassigned(account, this.d);
    return account;
  }

  async update(id: string, input: AccountInput): Promise<Account> {
    const all = await this.list();
    const current = find(all, id);
    const updated = makeAccount(id, input, all);
    const moved =
      updated.bankId !== current.bankId || connectionOf(updated) !== connectionOf(current) || updated.type !== current.type;
    if (moved) {
      const { expenses, pulled } = await this.usageOf(id);
      if (expenses || pulled) throw new ExpenseError('accountLocked');
      // Its last pull, if any, was of another account at the bank.
      await this.forgetPull(id);
    }
    const saved = moved || !current.bankAccount ? updated : { ...updated, bankAccount: current.bankAccount };
    await this.d.accounts.save(saved);
    if (moved) await adoptUnassigned(saved, this.d);
    return saved;
  }

  async usage(): Promise<ReadonlyMap<string, AccountUsage>> {
    const accounts = await this.list();
    return new Map(await Promise.all(accounts.map(async ({ id }) => [id, await this.usageOf(id)] as const)));
  }

  async remove(id: string, moveTo?: string): Promise<void> {
    const all = await this.list();
    find(all, id);
    if (moveTo === id) throw new ExpenseError('accountSameTarget');
    if (moveTo) find(all, moveTo);
    if ((await this.usageOf(id)).pulled) throw new ExpenseError('accountPulled');
    // The account goes last: if a write fails, nothing points at an account that is gone.
    const expenses = (await this.d.expenses.list()).filter((e) => e.accountId === id);
    if (expenses.length) await this.d.expenses.saveMany(expenses.map((e) => ({ ...e, accountId: moveTo })));
    await this.forgetPull(id);
    await this.d.accounts.remove(id);
  }

  private async usageOf(id: string): Promise<AccountUsage> {
    const [expenses, raw, sync] = await Promise.all([this.d.expenses.list(), this.d.raw.list(), this.d.sync.list()]);
    const its = expenses.filter((e) => e.accountId === id);
    return {
      expenses: its.length,
      // Deleted bank transactions count too: their records keep a pull from bringing them back.
      pulled: its.some(isBankExpense) || raw.some((t) => t.accountId === id),
      lastPulledAt: sync.find((s) => s.id === id)?.lastPulledAt,
    };
  }

  private async forgetPull(id: string): Promise<void> {
    if ((await this.d.sync.list()).some((s) => s.id === id)) await this.d.sync.remove(id);
  }
}

const find = (all: readonly Account[], id: string): Account => {
  const found = all.find((a) => a.id === id);
  if (!found) throw new ExpenseError('accountUnknown', { id });
  return found;
};
