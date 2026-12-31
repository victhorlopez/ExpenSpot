import { Banner, Button, Checkbox, Icon, Modal, Select, Text, TextField, type Option } from '@kit';
import { useState, type FormEvent } from 'react';
import type { Account } from '../../../../domain/account';
import type { Expense } from '../../../../domain/expense';
import { parseAmountToCents } from '../../../../domain/money';
import { isBankExpense } from '../../../../domain/receiptMatch';
import { useI18n } from '../i18n/I18nContext';
import { useServices } from '../ServicesContext';
import { accountOptions } from './accountOptions';

/** Edits or deletes one transaction. */
export const EditExpenseDialog = ({
  expense: e,
  lineCount,
  categoryOptions,
  accounts,
  onClose,
  onSaved,
}: {
  expense: Expense;
  /** Lines of the ticket attached to it. */
  lineCount: number;
  categoryOptions: readonly Option[];
  accounts: readonly Account[];
  onClose: () => void;
  onSaved: () => void;
}) => {
  const { expenses } = useServices();
  const { t, errorText, storedText } = useI18n();
  /** What was typed, or the saved text when it still shows the translation of it. */
  const typed = (value: string, saved: string) => (value === storedText(saved) ? saved : value);
  const [date, setDate] = useState(e.date);
  const [description, setDescription] = useState(() => storedText(e.description));
  const [merchant, setMerchant] = useState(() => storedText(e.merchant ?? ''));
  const [amount, setAmount] = useState((Math.abs(e.amount.cents) / 100).toFixed(2).replace('.', ','));
  const [moneyIn, setMoneyIn] = useState(e.amount.cents > 0);
  const [categoryId, setCategoryId] = useState(e.categoryId);
  const [accountId, setAccountId] = useState(e.accountId ?? '');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fromBank = isBankExpense(e);
  const manual = e.source === 'manual';
  const accountName = accounts.find((a) => a.id === e.accountId)?.name;

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      onSaved();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const cents = parseAmountToCents(amount);
    if (cents === null || cents === 0) return setError(t.common.enterAmount);
    const amountCents = moneyIn ? Math.abs(cents) : -Math.abs(cents);
    void run(() =>
      expenses.update(e.id, {
        date,
        description: typed(description, e.description),
        merchant: typed(merchant, e.merchant ?? ''),
        amountCents,
        categoryId,
        ...(manual && { accountId }),
      }),
    );
  };

  const close = () => !busy && onClose();

  if (confirming)
    return (
      <Modal title={t.transactions.deleteTitle} onEscape={close}>
        <Text as="p">
          {t.transactions.deleteText(storedText(e.description), lineCount)} {fromBank && `${t.transactions.deleteFromBank} `}
          {t.common.cannotUndo}
        </Text>
        {error && <Banner tone="error">{error}</Banner>}
        <div className="row end">
          <Button variant="text" autoFocus disabled={busy} onClick={() => { setError(null); setConfirming(false); }}>{t.common.cancel}</Button>
          <Button disabled={busy} onClick={() => run(() => expenses.remove(e.id))}>{busy ? t.common.deleting : t.common.delete}</Button>
        </div>
      </Modal>
    );

  return (
    <Modal title={t.transactions.edit} onEscape={close}>
      <form className="modal-form" onSubmit={submit}>
        <TextField label={t.common.description} value={description} onChange={(ev) => setDescription(ev.target.value)} required autoFocus width="full" />
        <TextField label={t.transactions.merchantOptional} value={merchant} onChange={(ev) => setMerchant(ev.target.value)} width="full" />
        <TextField label={t.common.date} type="date" value={date} onChange={(ev) => setDate(ev.target.value)} required disabled={fromBank} width="full" />
        <TextField label={t.transactions.amountEur} inputMode="decimal" value={amount} onChange={(ev) => setAmount(ev.target.value)} required disabled={fromBank} width="full" />
        {fromBank ? (
          <Text muted small>{t.transactions.bankLocked}</Text>
        ) : (
          <Checkbox checked={moneyIn} onChange={setMoneyIn} label={t.common.moneyIn} />
        )}
        <Select label={t.common.category} value={categoryId} onChange={setCategoryId} options={categoryOptions} />
        {manual && accounts.length > 0 && (
          <Select label={t.transactions.account} value={accountId} onChange={setAccountId} options={accountOptions(accounts, t)} />
        )}
        {fromBank && accountName && <TextField label={t.transactions.account} value={accountName} disabled width="full" />}
        {error && <Banner tone="error">{error}</Banner>}
        <div className="row end">
          <Button type="button" variant="outlined" disabled={busy} onClick={() => { setError(null); setConfirming(true); }}><Icon name="delete" /> {t.common.delete}</Button>
          <Button type="button" variant="text" disabled={busy} onClick={close}>{t.common.cancel}</Button>
          <Button type="submit" disabled={busy}>{busy ? t.common.saving : t.common.save}</Button>
        </div>
      </form>
    </Modal>
  );
};
