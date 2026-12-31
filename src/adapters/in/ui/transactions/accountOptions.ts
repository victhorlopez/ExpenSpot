import type { Option } from '@kit';
import type { Account } from '../../../../domain/account';
import type { Messages } from '../i18n/en';

/** Every account, after "No account" (an empty value). */
export const accountOptions = (accounts: readonly Account[], t: Messages): Option[] => [
  { value: '', label: t.transactions.noAccount },
  ...accounts.map((a) => ({ value: a.id, label: a.name })),
];
