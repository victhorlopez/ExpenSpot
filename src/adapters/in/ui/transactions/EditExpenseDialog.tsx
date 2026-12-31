import { Banner, Button, Checkbox, Icon, Modal, Select, Text, TextField, type Option } from '@kit';
import { useState, type FormEvent } from 'react';
import type { Expense } from '../../../../domain/expense';
import { parseAmountToCents } from '../../../../domain/money';
import { isBankExpense } from '../../../../domain/receiptMatch';
import { useServices } from '../ServicesContext';

/** Edits or deletes one transaction. */
export const EditExpenseDialog = ({
  expense: e,
  lineCount,
  categoryOptions,
  onClose,
  onSaved,
}: {
  expense: Expense;
  /** Lines of the ticket attached to it. */
  lineCount: number;
  categoryOptions: readonly Option[];
  onClose: () => void;
  onSaved: () => void;
}) => {
  const { expenses } = useServices();
  const [date, setDate] = useState(e.date);
  const [description, setDescription] = useState(e.description);
  const [merchant, setMerchant] = useState(e.merchant ?? '');
  const [amount, setAmount] = useState((Math.abs(e.amount.cents) / 100).toFixed(2).replace('.', ','));
  const [moneyIn, setMoneyIn] = useState(e.amount.cents > 0);
  const [categoryId, setCategoryId] = useState(e.categoryId);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fromBank = isBankExpense(e);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      onSaved();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const cents = parseAmountToCents(amount);
    if (cents === null || cents === 0) return setError('Enter a valid amount');
    const amountCents = moneyIn ? Math.abs(cents) : -Math.abs(cents);
    void run(() => expenses.update(e.id, { date, description, merchant, amountCents, categoryId }));
  };

  const close = () => !busy && onClose();

  if (confirming)
    return (
      <Modal title="Delete transaction?" onEscape={close}>
        <Text as="p">
          “{e.description}” will be deleted{lineCount > 0 && `, with the ${lineCount} item${lineCount === 1 ? '' : 's'} of its ticket`}.
          {fromBank && ' Later pulls from the bank will not bring it back.'} This cannot be undone.
        </Text>
        {error && <Banner tone="error">{error}</Banner>}
        <div className="row end">
          <Button variant="text" autoFocus disabled={busy} onClick={() => { setError(null); setConfirming(false); }}>Cancel</Button>
          <Button disabled={busy} onClick={() => run(() => expenses.remove(e.id))}>{busy ? 'Deleting…' : 'Delete'}</Button>
        </div>
      </Modal>
    );

  return (
    <Modal title="Edit transaction" onEscape={close}>
      <form className="modal-form" onSubmit={submit}>
        <TextField label="Description" value={description} onChange={(ev) => setDescription(ev.target.value)} required autoFocus width="full" />
        <TextField label="Merchant (optional)" value={merchant} onChange={(ev) => setMerchant(ev.target.value)} width="full" />
        <TextField label="Date" type="date" value={date} onChange={(ev) => setDate(ev.target.value)} required disabled={fromBank} width="full" />
        <TextField label="Amount (€)" inputMode="decimal" value={amount} onChange={(ev) => setAmount(ev.target.value)} required disabled={fromBank} width="full" />
        {fromBank ? (
          <Text muted small>Date and amount come from your bank and can't be changed.</Text>
        ) : (
          <Checkbox checked={moneyIn} onChange={setMoneyIn} label="Money in (income or refund)" />
        )}
        <Select label="Category" value={categoryId} onChange={setCategoryId} options={categoryOptions} />
        {error && <Banner tone="error">{error}</Banner>}
        <div className="row end">
          <Button type="button" variant="outlined" disabled={busy} onClick={() => { setError(null); setConfirming(true); }}><Icon name="delete" /> Delete</Button>
          <Button type="button" variant="text" disabled={busy} onClick={close}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
        </div>
      </form>
    </Modal>
  );
};
