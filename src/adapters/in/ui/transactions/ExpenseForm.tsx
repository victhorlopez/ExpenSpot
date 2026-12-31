import { Banner, Button, Card, Checkbox, Select, TextField } from '@kit';
import { useState, type FormEvent } from 'react';
import type { Category } from '../../../../domain/category';
import { parseAmountToCents } from '../../../../domain/money';
import { useServices } from '../ServicesContext';

const AUTO = '__auto__';

export const ExpenseForm = ({ categories, onAdded }: { categories: Category[]; onAdded: () => void }) => {
  const { expenses } = useServices();
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [moneyIn, setMoneyIn] = useState(false);
  const [categoryId, setCategoryId] = useState(AUTO);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const cents = parseAmountToCents(amount);
    if (cents === null || cents === 0) return setError('Enter a valid amount');
    try {
      await expenses.add({
        date,
        description,
        amountCents: moneyIn ? Math.abs(cents) : -Math.abs(cents),
        categoryId: categoryId === AUTO ? undefined : categoryId,
      });
      setDescription('');
      setAmount('');
      setError(null);
      onAdded();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <Card title="Add expense">
      <form className="form-grid" onSubmit={submit}>
        <TextField label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required width="full" />
        <TextField label="Description" placeholder="e.g. REWE" value={description} onChange={(e) => setDescription(e.target.value)} required width="full" />
        <TextField label="Amount" placeholder="12,34" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required width="full" />
        <Select
          label="Category"
          value={categoryId}
          onChange={setCategoryId}
          options={[{ value: AUTO, label: 'Auto-classify' }, ...categories.map((c) => ({ value: c.id, label: c.name }))]}
        />
        <Checkbox checked={moneyIn} onChange={setMoneyIn} label="Money in (income or refund)" />
        <Button type="submit">Add</Button>
      </form>
      {error && <Banner tone="error">{error}</Banner>}
    </Card>
  );
};
