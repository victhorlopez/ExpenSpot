import { AppError } from './appError';

/** Which of a bank's accounts to pull. */
export type AccountType = 'giro' | 'savings';

/** The banks' own product names: the same in every language. */
export const ACCOUNT_TYPE_NAME: Record<AccountType, string> = { giro: 'Girokonto', savings: 'Tagesgeld' };

export interface Bank {
  /** The id of its connector. */
  readonly id: string;
  readonly name: string;
  readonly types: readonly AccountType[];
}

/** Banks whose transactions can be pulled. */
export const BANKS: readonly Bank[] = [{ id: 'comdirect', name: 'comdirect', types: ['giro', 'savings'] }];

/** Where transactions are booked (one row in the Accounts tab). Never holds login data. */
export interface Account {
  readonly id: string;
  readonly name: string;
  /** Left out for cash and for banks that cannot be pulled. */
  readonly bankId?: string;
  /** Always set together with bankId. */
  readonly type?: AccountType;
}

export interface AccountInput {
  name: string;
  bankId?: string;
  type?: AccountType;
}

/** Checks what the user typed against the other accounts. */
export const makeAccount = (id: string, input: AccountInput, existing: readonly Account[]): Account => {
  const others = existing.filter((a) => a.id !== id);
  const name = input.name.trim();
  if (!name) throw new AppError('accountNameRequired');
  // A name typed into the sheet by hand may be a number.
  if (others.some((a) => String(a.name).toLowerCase() === name.toLowerCase())) throw new AppError('accountNameTaken', { name });
  if (!input.bankId) return { id, name };

  const bank = BANKS.find((b) => b.id === input.bankId);
  if (!bank) throw new Error(`Unknown bank: ${input.bankId}`);
  const type = input.type ?? bank.types[0];
  if (!bank.types.includes(type)) throw new Error(`${bank.name} has no ${type} accounts`);
  // A pull finds the account at the bank by its type, so two of one type would get the same transactions.
  if (others.some((a) => a.bankId === bank.id && a.type === type))
    throw new AppError('accountTypeTaken', { bank: bank.name, type: ACCOUNT_TYPE_NAME[type] });
  return { id, name, bankId: bank.id, type };
};
