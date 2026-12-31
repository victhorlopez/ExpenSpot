import { Banner, Button, Card, Icon, IconButton, ItemList, Modal, PageTitle, Select, seriesColor, Text } from '@kit';
import { useState } from 'react';
import type { AccountUsage, BankSyncStatus } from '../../../../application/ports/in';
import { ACCOUNT_TYPE_NAME, bankName, connectionOf, type Account } from '../../../../domain/account';
import { useBankSync } from '../banksync/BankSync';
import { useAsync } from '../common/useAsync';
import type { Messages } from '../i18n/en';
import { useI18n } from '../i18n/I18nContext';
import { useServices } from '../ServicesContext';
import { accountOptions } from '../transactions/accountOptions';
import { AccountForm } from './AccountForm';

const NO_USAGE: AccountUsage = { expenses: 0, pulled: false };

export const AccountsPage = () => {
  const { accounts, banks } = useServices();
  const { version, connect } = useBankSync();
  const { t, errorText, dateTimeLabel, dateLabel } = useI18n();
  const [state, reload] = useAsync(
    async () => {
      const [list, usage, statuses] = await Promise.all([accounts.list(), accounts.usage(), banks.statuses()]);
      return { list, usage, statusOf: new Map(statuses.map((s) => [s.accountId, s])) };
    },
    [accounts, banks, version],
  );
  const data = state.data;
  const [editing, setEditing] = useState<Account | null>(null);
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Account | null>(null);
  const showForm = adding || !!editing;
  const closeForm = () => {
    setEditing(null);
    setAdding(false);
  };
  const usageOf = (a: Account) => data?.usage.get(a.id) ?? NO_USAGE;
  const isLocked = (u: AccountUsage) => u.expenses > 0 || u.pulled;

  return (
    <div className="page">
      <div className="page-head">
        <PageTitle>{t.nav.accounts}</PageTitle>
        <Button variant={showForm ? 'outlined' : 'filled'} onClick={() => (showForm ? closeForm() : setAdding(true))}>
          {showForm ? t.common.close : <><Icon name="add" /> {t.accounts.add}</>}
        </Button>
      </div>
      <Text as="p" muted>{t.accounts.intro}</Text>

      {state.status === 'error' && <Banner tone="error">{t.accounts.loadError(errorText(state.error))}</Banner>}
      {!data && <Card><Text muted>{t.common.loading}</Text></Card>}

      {showForm && (
        <AccountForm
          key={editing?.id ?? 'new'}
          editing={editing ?? undefined}
          locked={!!editing && isLocked(usageOf(editing))}
          onSaved={(saved) => {
            closeForm();
            reload();
            if (connectionOf(saved) === 'enablebanking' && !saved.bankAccount) connect(saved.id);
          }}
        />
      )}

      {data && (
        <Card>
          {data.list.length === 0 ? (
            <Text muted>{t.accounts.none}</Text>
          ) : (
            <ItemList
              divided
              items={data.list.map((a, i) => {
                const used = usageOf(a);
                const status = data.statusOf.get(a.id);
                return {
                  key: a.id,
                  icon: a.bankId ? 'wallet' : 'money',
                  color: seriesColor(i),
                  title: a.name,
                  meta: (
                    <>
                      {a.bankId && (
                        <span>{[bankName(a.bankId), a.type ? ACCOUNT_TYPE_NAME[a.type] : a.connection && t.accounts.connections[a.connection]].filter(Boolean).join(' · ')}</span>
                      )}
                      {status?.approval && <span>{approvalText(status, t, dateLabel)}</span>}
                      <span>{t.accounts.transactions(used.expenses)}</span>
                      {connectionOf(a) && (
                        <span>{used.lastPulledAt ? t.accounts.lastPulled(dateTimeLabel(used.lastPulledAt)) : t.accounts.neverPulled}</span>
                      )}
                    </>
                  ),
                  actions: (
                    <>
                      {status?.approval && status.approval !== 'valid' && (
                        <Button variant="tonal" size="sm" onClick={() => connect(a.id)}>
                          {status.approval === 'none' ? t.bank.connect : t.bank.reconnect}
                        </Button>
                      )}
                      <IconButton icon="edit" label={t.accounts.edit(a.name)} onClick={() => { setAdding(false); setEditing(a); window.scrollTo({ top: 0 }); }} />
                      <IconButton icon="delete" label={t.accounts.delete(a.name)} onClick={() => setDeleting(a)} />
                    </>
                  ),
                };
              })}
            />
          )}
        </Card>
      )}

      {data && deleting && (
        <DeleteDialog
          account={deleting}
          usage={usageOf(deleting)}
          others={data.list.filter((a) => a.id !== deleting.id)}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null);
            closeForm();
            reload();
          }}
        />
      )}
    </div>
  );
};

const approvalText = (s: BankSyncStatus, t: Messages, dateLabel: (iso: string) => string): string =>
  s.approval === 'none'
    ? t.accounts.notConnected
    : s.approval === 'expired'
      ? t.accounts.approvalExpired
      : t.accounts.approvedUntil(dateLabel(s.approvedUntil!));

const DeleteDialog = ({
  account,
  usage,
  others,
  onClose,
  onDeleted,
}: {
  account: Account;
  usage: AccountUsage;
  others: readonly Account[];
  onClose: () => void;
  onDeleted: () => void;
}) => {
  const { accounts } = useServices();
  const { t, errorText } = useI18n();
  const [moveTo, setMoveTo] = useState(others[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (usage.pulled)
    return (
      <Modal title={t.accounts.delete(account.name)} onEscape={onClose}>
        <Text as="p">{t.errors.accountPulled}</Text>
        <div className="row end"><Button autoFocus onClick={onClose}>{t.common.close}</Button></div>
      </Modal>
    );

  const remove = async () => {
    setBusy(true);
    try {
      await accounts.remove(account.id, moveTo || undefined);
      onDeleted();
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  };

  return (
    <Modal title={t.accounts.deleteTitle(account.name)} onEscape={() => !busy && onClose()}>
      {usage.expenses > 0 && (
        <Select label={t.accounts.moveTo(usage.expenses)} value={moveTo} onChange={setMoveTo} options={accountOptions(others, t)} />
      )}
      <Text muted>{t.common.cannotUndo}</Text>
      {error && <Banner tone="error">{error}</Banner>}
      <div className="row end">
        <Button variant="text" autoFocus disabled={busy} onClick={onClose}>{t.common.cancel}</Button>
        <Button disabled={busy} onClick={remove}>{busy ? t.common.deleting : t.common.delete}</Button>
      </div>
    </Modal>
  );
};
