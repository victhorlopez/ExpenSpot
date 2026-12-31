// "Your comdirect data is X days old" popup: opens by itself when the data is stale
// (once per browser session) and from the "Pull from comdirect" button.
// Login fields are plain form fields with standard names so Bitwarden (or any
// password manager) can fill them; nothing typed here is stored.
import { Banner, Button, Modal, Select, Text, TextField } from '@kit';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import type { BankSyncStatus, ImportResult } from '../../../../application/ports/in';
import type { PullProgress, TanChallenge } from '../../../../application/ports/out';
import { ACCOUNT_TYPE_NAME } from '../../../../domain/account';
import { AppError } from '../../../../domain/appError';
import type { Messages } from '../i18n/en';
import { useI18n } from '../i18n/I18nContext';
import { useServices } from '../ServicesContext';

const IGNORE_KEY = 'expenspot:bank-sync:ignored';

interface BankSyncContext {
  /** Name of the bank that can be pulled, or undefined when none is configured. */
  available?: string;
  open: () => void;
  /** Increases after each successful pull so pages can reload. */
  version: number;
}

const Ctx = createContext<BankSyncContext>({ open: () => {}, version: 0 });
export const useBankSync = () => useContext(Ctx);

type Progress = PullProgress | { step: 'starting' } | { step: 'confirming' };

type Step =
  | { kind: 'closed' }
  | { kind: 'prompt' }
  | { kind: 'login' }
  | { kind: 'running'; progress: Progress }
  | { kind: 'tan'; challenge: TanChallenge; answer: (tan: string | undefined) => void; cancel: () => void }
  | { kind: 'done'; result: ImportResult }
  | { kind: 'error'; error: unknown };

export const BankSyncProvider = ({ children }: { children: ReactNode }) => {
  const { accounts, banks } = useServices();
  const { t } = useI18n();
  const navigate = useNavigate();
  const connector = useMemo(() => banks.connectors().find((c) => c.supports.includes('api')), [banks]);
  /** One per account that can be pulled; undefined while loading. */
  const [statuses, setStatuses] = useState<BankSyncStatus[]>();
  const [chosen, setChosen] = useState<string>();
  const [step, setStep] = useState<Step>({ kind: 'closed' });
  const [version, setVersion] = useState(0);
  /** Days of history to read; undefined continues from the last booking. */
  const [daysBack, setDaysBack] = useState<number>();

  const refresh = useCallback(async () => {
    if (!connector) return [];
    const its = (await accounts.list()).filter((a) => a.bankId === connector.id);
    const list = await Promise.all(its.map((a) => banks.status(a.id)));
    setStatuses(list);
    return list;
  }, [accounts, banks, connector]);
  /** The account picked in the popup, else the first one with old data. */
  const status = statuses?.find((s) => s.accountId === chosen) ?? statuses?.find((s) => s.stale) ?? statuses?.[0];

  // Prompt once per browser session when the data is stale.
  useEffect(() => {
    refresh()
      .then((list) => list.some((s) => s.stale) && sessionStorage.getItem(IGNORE_KEY) !== '1' && setStep({ kind: 'prompt' }))
      .catch(() => {});
  }, [refresh]);

  const open = useCallback(() => {
    void refresh().catch(() => {});
    setDaysBack(undefined);
    setChosen(undefined);
    setStep({ kind: 'prompt' });
  }, [refresh]);

  const close = () => setStep({ kind: 'closed' });
  const ignore = () => {
    sessionStorage.setItem(IGNORE_KEY, '1');
    close();
  };

  const start = async (form: HTMLFormElement) => {
    if (!status) return;
    // Fixed for this pull: the default choice changes once this account is up to date.
    const { accountId } = status;
    setChosen(accountId);
    const f = new FormData(form);
    const credentials = {
      username: String(f.get('username') ?? '').trim(),
      password: String(f.get('password') ?? ''),
      clientId: String(f.get('client_id') ?? '').trim(),
      clientSecret: String(f.get('client_secret') ?? '').trim(),
    };
    form.reset();
    setStep({ kind: 'running', progress: { step: 'starting' } });
    try {
      const result = await banks.pull(
        accountId,
        credentials,
        (challenge) =>
          new Promise((resolve, reject) =>
            setStep({
              kind: 'tan',
              challenge,
              answer: (tan) => (setStep({ kind: 'running', progress: { step: 'confirming' } }), resolve(tan)),
              cancel: () => reject(new AppError('tanCancelled')),
            }),
          ),
        (progress) => setStep({ kind: 'running', progress }),
        daysBack,
      );
      setStep({ kind: 'done', result });
      setVersion((v) => v + 1);
      void refresh();
    } catch (error) {
      setStep({ kind: 'error', error });
    }
  };

  const value = useMemo(() => ({ available: connector?.displayName, open, version }), [connector, open, version]);
  const busy = step.kind === 'running' || step.kind === 'tan';

  return (
    <Ctx.Provider value={value}>
      {children}
      {connector && step.kind !== 'closed' && (
        <Modal title={t.bank.title(connector.displayName)} onEscape={busy ? undefined : close}>
          <Body step={step} status={status} statuses={statuses} bank={connector.displayName} onAccount={setChosen} onAddAccount={() => { close(); navigate('/accounts'); }} daysBack={daysBack} onDaysBack={setDaysBack} onPull={() => setStep({ kind: 'login' })} onIgnore={ignore} onClose={close} onSubmit={start} />
        </Modal>
      )}
    </Ctx.Provider>
  );
};

const age = (s: BankSyncStatus | undefined, t: Messages) => {
  if (!s) return t.bank.checking;
  const name = s.accountName;
  if (s.ageDays === null) return t.bank.neverPulled(name);
  if (s.ageDays === 0) return t.bank.pulledToday(name);
  return t.bank.age(name, s.ageDays);
};

const progressText = (p: Progress, t: Messages): string => {
  switch (p.step) {
    case 'starting': return t.bank.starting;
    case 'login': return t.bank.loggingIn;
    case 'tan': return t.bank.waitingTan;
    case 'confirming': return t.bank.confirmingTan;
    case 'account': return t.bank.findingAccount(ACCOUNT_TYPE_NAME[p.type]);
    case 'fetching': return t.bank.fetched(p.count);
  }
};

const Body = ({
  step,
  status,
  statuses,
  bank,
  onAccount,
  onAddAccount,
  daysBack,
  onDaysBack,
  onPull,
  onIgnore,
  onClose,
  onSubmit,
}: {
  step: Step;
  status?: BankSyncStatus;
  statuses?: readonly BankSyncStatus[];
  bank: string;
  onAccount: (accountId: string) => void;
  onAddAccount: () => void;
  daysBack?: number;
  onDaysBack: (days: number | undefined) => void;
  onPull: () => void;
  onIgnore: () => void;
  onClose: () => void;
  onSubmit: (form: HTMLFormElement) => void;
}) => {
  const { t, errorText } = useI18n();
  switch (step.kind) {
    case 'prompt':
      if (statuses?.length === 0)
        return (
          <>
            <p>{t.bank.noAccount(bank)}</p>
            <div className="row end">
              <Button variant="text" onClick={onClose}>{t.common.close}</Button>
              <Button onClick={onAddAccount}>{t.bank.addAccount}</Button>
            </div>
          </>
        );
      return (
        <>
          {status && statuses && statuses.length > 1 && (
            <Select
              label={t.bank.account}
              value={status.accountId}
              onChange={onAccount}
              options={statuses.map((s) => ({ value: s.accountId, label: s.accountName }))}
            />
          )}
          <p>{age(status, t)}</p>
          <Select
            label={t.bank.howFarBack}
            value={String(daysBack ?? '')}
            onChange={(v) => onDaysBack(v ? Number(v) : undefined)}
            options={[
              { value: '', label: status?.ageDays === null ? t.bank.defaultRange : t.bank.sinceLast },
              { value: '365', label: t.bank.months(12) },
              { value: '730', label: t.bank.months(24) },
              { value: '1095', label: t.bank.months(36) },
            ]}
          />
          <div className="row end">
            <Button variant="text" onClick={onIgnore}>{t.bank.ignore}</Button>
            <Button disabled={!status} onClick={onPull}>{t.bank.pullNow}</Button>
          </div>
        </>
      );
    case 'login':
      return <LoginForm onSubmit={onSubmit} onCancel={onClose} />;
    case 'running':
      return <Text as="p" muted role="status">{progressText(step.progress, t)}</Text>;
    case 'tan':
      return <TanStep step={step} />;
    case 'done':
      return (
        <>
          <p>
            {t.bank.result(step.result.imported, step.result.skippedDuplicates)}
            {step.result.matchedTickets > 0 && ` ${t.bank.matched(step.result.matchedTickets)}`}
          </p>
          <div className="row end"><Button onClick={onClose}>{t.common.close}</Button></div>
        </>
      );
    case 'error':
      return (
        <>
          <Banner tone="error">{errorText(step.error)}</Banner>
          <div className="row end">
            <Button variant="text" onClick={onClose}>{t.common.close}</Button>
            <Button onClick={onPull}>{t.bank.tryAgain}</Button>
          </div>
        </>
      );
    default:
      return null;
  }
};

/** Field names match a Bitwarden login item: username, password, and custom fields client_id / client_secret. */
const LoginForm = ({ onSubmit, onCancel }: { onSubmit: (f: HTMLFormElement) => void; onCancel: () => void }) => {
  const { t } = useI18n();
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSubmit(e.currentTarget);
  };
  return (
    <form className="modal-form" onSubmit={submit} autoComplete="on">
      <TextField label="Zugangsnummer" id="username" name="username" autoComplete="username" required width="full" />
      <TextField label="PIN" id="password" name="password" type="password" autoComplete="current-password" required width="full" />
      <details>
        <summary><Text muted small>{t.bank.relayHint}</Text></summary>
        <TextField label="client_id" id="client_id" name="client_id" autoComplete="off" width="full" />
        <TextField label="client_secret" id="client_secret" name="client_secret" type="password" autoComplete="off" width="full" />
      </details>
      <Text as="p" muted small>{t.bank.privacy}</Text>
      <div className="row end">
        <Button variant="text" type="button" onClick={onCancel}>{t.common.cancel}</Button>
        <Button type="submit">{t.bank.logIn}</Button>
      </div>
    </form>
  );
};

const TanStep = ({ step }: { step: Extract<Step, { kind: 'tan' }> }) => {
  const input = useRef<HTMLInputElement>(null);
  const { challenge } = step;
  const { t } = useI18n();
  if (challenge.kind === 'push')
    return (
      <>
        <p>{t.bank.approve}</p>
        <div className="row end">
          <Button variant="text" onClick={step.cancel}>{t.common.cancel}</Button>
          <Button onClick={() => step.answer(undefined)}>{t.bank.approved}</Button>
        </div>
      </>
    );
  return (
    <form
      className="modal-form"
      onSubmit={(e) => {
        e.preventDefault();
        step.answer(input.current?.value.trim());
      }}
    >
      {challenge.kind === 'photo' ? (
        <img className="phototan" src={challenge.image} alt={t.bank.photoTan} />
      ) : (
        <p>{t.bank.smsTan}</p>
      )}
      <TextField ref={input} label="TAN" name="tan" inputMode="numeric" autoComplete="one-time-code" required autoFocus width="full" />
      <div className="row end">
        <Button variant="text" type="button" onClick={step.cancel}>{t.common.cancel}</Button>
        <Button type="submit">{t.bank.confirm}</Button>
      </div>
    </form>
  );
};
