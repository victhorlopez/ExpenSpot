import { Banner, Button, Card, Select, Text, TextField } from '@kit';
import { useState, type FormEvent } from 'react';
import { ACCOUNT_TYPE_NAME, BANKS, type Account, type AccountType } from '../../../../domain/account';
import { useI18n } from '../i18n/I18nContext';
import { useServices } from '../ServicesContext';

/** Adds an account, or changes one. `locked`: it has transactions, so only its name can change. */
export const AccountForm = ({ editing, locked, onSaved }: { editing?: Account; locked: boolean; onSaved: () => void }) => {
  const { accounts } = useServices();
  const { t, errorText } = useI18n();
  const [name, setName] = useState(editing?.name ?? '');
  const [bankId, setBankId] = useState(editing ? (editing.bankId ?? '') : BANKS[0].id);
  const [type, setType] = useState<AccountType>(editing?.type ?? 'giro');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const bank = BANKS.find((b) => b.id === bankId);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const input = { name, ...(bank && { bankId: bank.id, type }) };
      await (editing ? accounts.update(editing.id, input) : accounts.add(input));
      onSaved();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <Card title={editing ? t.accounts.edit(editing.name) : t.accounts.new}>
      <form className="form-grid" onSubmit={submit}>
        <TextField label={t.accounts.name} placeholder={t.accounts.nameExample} value={name} onChange={(e) => setName(e.target.value)} required width="full" />
        {!locked && (
          <Select
            label={t.accounts.bank}
            value={bankId}
            onChange={setBankId}
            options={[...BANKS.map((b) => ({ value: b.id, label: b.name })), { value: '', label: t.accounts.noBank }]}
          />
        )}
        {!locked && bank && (
          <Select
            label={t.accounts.type}
            value={type}
            onChange={(v) => setType(v as AccountType)}
            options={bank.types.map((x) => ({ value: x, label: ACCOUNT_TYPE_NAME[x] }))}
          />
        )}
        <Button type="submit" disabled={busy}>{busy ? t.common.saving : editing ? t.common.save : t.accounts.add}</Button>
      </form>
      {locked && <Text as="p" muted>{t.accounts.locked}</Text>}
      {bank && <Text as="p" muted>{t.accounts.noLogin} {!locked && type === 'giro' && t.accounts.adopts}</Text>}
      {error && <Banner tone="error">{error}</Banner>}
    </Card>
  );
};
