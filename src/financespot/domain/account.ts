import { ExpenseError } from './expenseError';

/** Which of a bank's accounts to pull; only the comdirect API needs to be told. */
export type AccountType = 'giro' | 'savings';

/** The banks' own product names: the same in every language. */
export const ACCOUNT_TYPE_NAME: Record<AccountType, string> = { giro: 'Girokonto', savings: 'Tagesgeld' };
export const ACCOUNT_TYPES = Object.keys(ACCOUNT_TYPE_NAME) as AccountType[];

/** How an account's transactions are pulled: the id of the connector. */
export type ConnectionId = 'comdirect' | 'enablebanking';

export const COMDIRECT = 'comdirect';

/** A bank as Enable Banking lists it. */
export interface BankRef {
  readonly name: string;
  /** Two-letter code, e.g. "ES". */
  readonly country: string;
}

/** comdirect keeps the id it had before other banks could be chosen. */
const COMDIRECT_REF: BankRef = { name: 'Comdirect', country: 'DE' };

/** "ES/CaixaBank": the id says which bank it is, so saved accounts never depend on the bank list. */
export const bankIdOf = ({ name, country }: BankRef): string =>
  name === COMDIRECT_REF.name && country === COMDIRECT_REF.country ? COMDIRECT : `${country}/${name}`;

export const bankRefOf = (bankId: string): BankRef | undefined => {
  if (bankId === COMDIRECT) return COMDIRECT_REF;
  const [, country, name] = /^([A-Z]{2})\/(.+)$/.exec(bankId) ?? [];
  return name ? { name, country } : undefined;
};

export const bankName = (bankId: string): string => (bankId === COMDIRECT ? COMDIRECT : (bankRefOf(bankId)?.name ?? bankId));

/** What a bank offers, its own API first. Any bank can also do without. */
export const connectionsOf = (bankId: string): readonly ConnectionId[] =>
  bankId === COMDIRECT ? ['comdirect', 'enablebanking'] : bankRefOf(bankId) ? ['enablebanking'] : [];

/** Where transactions are booked (one row in the Accounts tab). Never holds login data. */
export interface Account {
  readonly id: string;
  readonly name: string;
  /** Left out for cash and for banks that are not in the list. */
  readonly bankId?: string;
  /** Left out when transactions are added by hand. */
  readonly connection?: ConnectionId;
  /** Only with the comdirect API. */
  readonly type?: AccountType;
  /** Enable Banking's lasting id of the account at the bank; set once the user has chosen it. */
  readonly bankAccount?: string;
}

/** Accounts saved before there was a choice have a bank and a type, and use the bank's own API. */
export const connectionOf = (a: Pick<Account, 'bankId' | 'connection' | 'type'>): string | undefined =>
  a.connection ?? (a.type ? a.bankId : undefined);

export interface AccountInput {
  name: string;
  bankId?: string;
  connection?: ConnectionId;
  type?: AccountType;
}

/** Checks what the user typed against the other accounts. */
export const makeAccount = (id: string, input: AccountInput, existing: readonly Account[]): Account => {
  const others = existing.filter((a) => a.id !== id);
  const name = input.name.trim();
  if (!name) throw new ExpenseError('accountNameRequired');
  // A name typed into the sheet by hand may be a number.
  if (others.some((a) => String(a.name).toLowerCase() === name.toLowerCase())) throw new ExpenseError('accountNameTaken', { name });
  const { bankId } = input;
  if (!bankId) return { id, name };
  if (!bankRefOf(bankId)) throw new Error(`Unknown bank: ${bankId}`);

  const connection = connectionOf(input);
  if (!connection) return { id, name, bankId };
  if (!connectionsOf(bankId).some((c) => c === connection)) throw new Error(`${bankId} has no connection ${connection}`);
  if (connection === 'enablebanking') return { id, name, bankId, connection };

  const type = input.type ?? 'giro';
  // A pull finds the account at the bank by its type, so two of one type would get the same transactions.
  if (others.some((a) => connectionOf(a) === COMDIRECT && a.type === type))
    throw new ExpenseError('accountTypeTaken', { bank: bankName(bankId), type: ACCOUNT_TYPE_NAME[type] });
  return { id, name, bankId, connection: 'comdirect', type };
};
