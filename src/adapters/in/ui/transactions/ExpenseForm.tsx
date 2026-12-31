import { Banner, Button, Card, Checkbox, Select, TextField } from '@kit';
import { useState, type FormEvent } from 'react';
import type { Account } from '../../../../domain/account';
import type { Category } from '../../../../domain/category';
import { parseAmountToCents } from '../../../../domain/money';
import { useI18n } from '../i18n/I18nContext';
import { useServices } from '../ServicesContext';
import { accountOptions } from './accountOptions';

const AUTO = '__auto__';

export const ExpenseForm = ({ categories, accounts, onAdded }: { categories: Category[]; accounts: readonly Account[]; onAdded: () => void }) => {
  const { expenses } = useServices();
  const { t, errorText, categoryOptions } = useI18n();
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [moneyIn, setMoneyIn] = useState(false);
  const [categoryId, setCategoryId] = useState(AUTO);
  const [accountId, setAccountId] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const cents = parseAmountToCents(amount);
    if (cents === null || cents === 0) return setError(t.common.enterAmount);
    try {
      await expenses.add({
        date,
        description,
        amountCents: moneyIn ? Math.abs(cents) : -Math.abs(cents),
        categoryId: categoryId === AUTO ? undefined : categoryId,
        accountId: accountId || undefined,
      });
      setDescription('');
      setAmount('');
      setError(null);
      onAdded();
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <Card title={t.transactions.addExpense}>
      <form className="form-grid" onSubmit={submit}>
        <TextField label={t.common.date} type="date" value={date} onChange={(e) => setDate(e.target.value)} required width="full" />
        <TextField label={t.common.description} placeholder={t.transactions.descriptionExample} value={description} onChange={(e) => setDescription(e.target.value)} required width="full" />
        <TextField label={t.common.amount} placeholder="12,34" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required width="full" />
        <Select
          label={t.common.category}
          value={categoryId}
          onChange={setCategoryId}
          options={[{ value: AUTO, label: t.transactions.autoClassify }, ...categoryOptions(categories)]}
        />
        {accounts.length > 0 && (
          <Select label={t.transactions.account} value={accountId} onChange={setAccountId} options={accountOptions(accounts, t)} />
        )}
        <Checkbox checked={moneyIn} onChange={setMoneyIn} label={t.common.moneyIn} />
        <Button type="submit">{t.transactions.add}</Button>
      </form>
      {error && <Banner tone="error">{error}</Banner>}
    </Card>
  );
};
