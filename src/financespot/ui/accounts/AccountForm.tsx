import { Banner, Button, Card, SearchSelect, Select, Text, TextField } from '@kit';
import { useMemo, useState, type FormEvent } from 'react';
import {
  ACCOUNT_TYPE_NAME,
  ACCOUNT_TYPES,
  bankIdOf,
  bankName,
  connectionOf,
  connectionsOf,
  type Account,
  type AccountType,
  type ConnectionId,
} from '../../domain/account';
import { useAsync } from '../../../shared/ui/common/useAsync';
import { useI18n } from '../i18n/useI18n';
import { useServices } from '../ServicesContext';

/** What people call a bank when the list has it under another name. */
const ALSO_KNOWN_AS: Record<string, string> = { 'ES/CaixaBank': 'La Caixa' };

/** Adds an account, or changes one. `locked`: it has transactions, so only its name can change. */
export const AccountForm = ({ editing, locked, onSaved }: { editing?: Account; locked: boolean; onSaved: (saved: Account) => void }) => {
  const { accounts, approvals } = useServices();
  const { t, language, errorText } = useI18n();
  const [name, setName] = useState(editing?.name ?? '');
  const [bankId, setBankId] = useState(editing?.bankId ?? '');
  /** undefined until the user picks one: then the bank's first usable connection is taken. */
  const [picked, setPicked] = useState<ConnectionId | ''>();
  const [type, setType] = useState<AccountType>(editing?.type ?? 'giro');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [banks] = useAsync(() => approvals.banks(), [approvals]);
  // Not an error worth showing: without a relay, or with an older one, it is simply not set up.
  const [ready] = useAsync(() => approvals.ready().catch(() => false), [approvals]);
  const options = useMemo(() => {
    const country = new Intl.DisplayNames([language], { type: 'region' });
    return (banks.data ?? [])
      .map((b) => {
        const id = bankIdOf(b);
        return { value: id, label: bankName(id), hint: country.of(b.country), keywords: ALSO_KNOWN_AS[id] };
      })
      .sort((a, b) => a.label.localeCompare(b.label) || (a.hint ?? '').localeCompare(b.hint ?? ''));
  }, [banks.data, language]);

  const usable = (c: ConnectionId) => c !== 'enablebanking' || ready.data === true;
  const saved = editing && editing.bankId === bankId ? ((connectionOf(editing) ?? '') as ConnectionId | '') : undefined;
  const connection = picked ?? saved ?? connectionsOf(bankId).find(usable) ?? '';

  const chooseBank = (id: string) => {
    setBankId(id);
    setPicked(undefined);
    if (id && !name.trim()) setName(bankName(id));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const input = {
        name,
        ...(bankId && { bankId, ...(connection && { connection }), ...(connection === 'comdirect' && { type }) }),
      };
      onSaved(await (editing ? accounts.update(editing.id, input) : accounts.add(input)));
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <Card title={editing ? t.accounts.edit(editing.name) : t.accounts.new}>
      <form className="form-grid roomy" onSubmit={submit}>
        {!locked && (
          <SearchSelect
            label={t.accounts.bank}
            placeholder={t.accounts.searchBank}
            value={bankId}
            selectedLabel={bankId && bankName(bankId)}
            onChange={chooseBank}
            options={options}
            noMatch={banks.status === 'loading' ? t.common.loading : t.accounts.bankNotFound}
            mustChoose={t.accounts.chooseBank}
          />
        )}
        {!locked && bankId && (
          <Select
            label={t.accounts.connection}
            value={connection}
            onChange={(v) => setPicked(v as ConnectionId | '')}
            options={[
              ...connectionsOf(bankId).map((c) => ({
                value: c,
                label: usable(c) || ready.status === 'loading' ? t.accounts.connections[c] : t.accounts.notSetUp(t.accounts.connections[c]),
                disabled: !usable(c),
              })),
              { value: '', label: t.accounts.byHand },
            ]}
          />
        )}
        {!locked && connection === 'comdirect' && (
          <Select
            label={t.accounts.type}
            value={type}
            onChange={(v) => setType(v as AccountType)}
            options={ACCOUNT_TYPES.map((x) => ({ value: x, label: ACCOUNT_TYPE_NAME[x] }))}
          />
        )}
        <TextField label={t.accounts.name} placeholder={t.accounts.nameExample} value={name} onChange={(e) => setName(e.target.value)} required width="full" />
        <Button type="submit" disabled={busy}>{busy ? t.common.saving : editing ? t.common.save : t.accounts.add}</Button>
      </form>
      {locked && <Text as="p" muted>{t.accounts.locked}</Text>}
      {!locked && !bankId && <Text as="p" muted>{t.accounts.noBankHint}</Text>}
      {connection === 'comdirect' && <Text as="p" muted>{t.accounts.noLogin} {!locked && type === 'giro' && t.accounts.adopts}</Text>}
      {connection === 'enablebanking' && !locked && <Text as="p" muted>{t.accounts.enableBankingHint}</Text>}
      {banks.status === 'error' && <Banner tone="error">{t.accounts.banksError(errorText(banks.error))}</Banner>}
      {error && <Banner tone="error">{error}</Banner>}
    </Card>
  );
};
