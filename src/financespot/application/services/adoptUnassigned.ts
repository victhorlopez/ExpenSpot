import type { Account } from '../../domain/account';
import type { BankSyncRepository, BankTransactionRepository, ExpenseRepository } from '../ports/out';

/**
 * Before accounts existed only the Girokonto was pulled, so bank data without an account
 * belongs to the bank's Girokonto. Does nothing once everything is linked, so it can be
 * repeated after a failed write.
 */
export const adoptUnassigned = async (
  account: Account,
  d: { expenses: ExpenseRepository; raw: BankTransactionRepository; sync: BankSyncRepository },
): Promise<void> => {
  const { id: accountId, bankId } = account;
  if (!bankId || account.type !== 'giro') return;

  const expenses = (await d.expenses.list()).filter((e) => e.source === `bank:${bankId}` && !e.accountId);
  if (expenses.length) await d.expenses.saveMany(expenses.map((e) => ({ ...e, accountId })));

  const raw = (await d.raw.list()).filter((t) => t.connectorId === bankId && !t.accountId);
  if (raw.length) await d.raw.saveMany(raw.map((t) => ({ ...t, accountId })));

  // The last pull used to be saved under the bank's id.
  const states = await d.sync.list();
  const old = states.find((s) => s.id === bankId);
  if (!old) return;
  if (!states.some((s) => s.id === accountId)) await d.sync.save({ ...old, id: accountId });
  await d.sync.remove(old.id);
};
