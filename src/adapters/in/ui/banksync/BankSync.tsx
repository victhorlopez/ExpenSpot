// "Your data is X days old" popup: opens by itself when an account's data is stale
// (once per browser session) and from the "Pull transactions" button. It also leads
// through connecting an account with an approval given at the bank.
// Login fields are plain form fields with standard names so Bitwarden (or any
// password manager) can fill them; nothing typed here is stored.
import { Banner, Button, Modal, Select, Text, TextField } from '@kit';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import type { BankAccountChoice, BankSyncStatus, ImportResult } from '../../../../application/ports/in';
import type { PullProgress, TanChallenge } from '../../../../application/ports/out';
import { ACCOUNT_TYPE_NAME } from '../../../../domain/account';
import { AppError } from '../../../../domain/appError';
import type { Messages } from '../i18n/en';
import { useI18n } from '../i18n/I18nContext';
import { useServices } from '../ServicesContext';
import { approvalRedirectUrl, takeApprovalReturn } from './approvalReturn';

const IGNORE_KEY = 'expenspot:bank-sync:ignored';

interface BankSyncContext {
  /** Whether any connection is configured. */
  available: boolean;
  open: () => void;
  /** Asks for the approval to read an account, then pulls it. May leave the page. */
  connect: (accountId: string) => void;
  /** Increases after each successful pull so pages can reload. */
  version: number;
}

const Ctx = createContext<BankSyncContext>({ available: false, open: () => {}, connect: () => {}, version: 0 });
export const useBankSync = () => useContext(Ctx);

type Progress = PullProgress | { step: 'starting' } | { step: 'confirming' };

type Step =
  | { kind: 'closed' }
  | { kind: 'prompt' }
  | { kind: 'login' }
  | { kind: 'connecting' }
  | { kind: 'choose'; accountId: string; choices: readonly BankAccountChoice[] }
  | { kind: 'running'; progress: Progress }
  | { kind: 'tan'; challenge: TanChallenge; answer: (tan: string | undefined) => void; cancel: () => void }
  | { kind: 'done'; result: ImportResult }
  | { kind: 'error'; error: unknown; retry?: () => void };

export const BankSyncProvider = ({ children }: { children: ReactNode }) => {
  const { banks, approvals } = useServices();
  const { t, language } = useI18n();
  const navigate = useNavigate();
  const available = useMemo(() => banks.connectors().some((c) => c.supports.some((kind) => kind !== 'file')), [banks]);
  /** One per account that can be pulled; undefined while loading. */
  const [statuses, setStatuses] = useState<BankSyncStatus[]>();
  const [chosen, setChosen] = useState<string>();
  const [step, setStep] = useState<Step>({ kind: 'closed' });
  const [version, setVersion] = useState(0);
  /** Days of history to read; undefined continues from the last booking. */
  const [daysBack, setDaysBack] = useState<number>();

  const refresh = useCallback(async () => {
    const list = await banks.statuses();
    setStatuses(list);
    return list;
  }, [banks]);
  /** The account picked in the popup, else the first one with old data. */
  const status = statuses?.find((s) => s.accountId === chosen) ?? statuses?.find((s) => s.stale) ?? statuses?.[0];

  // Prompt once per browser session when the data is stale.
  useEffect(() => {
    refresh()
      .then((list) => {
        // An account that was never connected has no old data to complain about.
        if (!list.some((s) => s.stale && s.approval !== 'none') || sessionStorage.getItem(IGNORE_KEY) === '1') return;
        setStep((now) => (now.kind === 'closed' ? { kind: 'prompt' } : now));
      })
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

  const pull = async (accountId: string, fetch: (onProgress: (p: PullProgress) => void) => Promise<ImportResult>, retry: () => void) => {
    // Fixed for this pull: the default choice changes once this account is up to date.
    setChosen(accountId);
    setStep({ kind: 'running', progress: { step: 'starting' } });
    try {
      const result = await fetch((progress) => setStep({ kind: 'running', progress }));
      setStep({ kind: 'done', result });
    } catch (error) {
      setStep({ kind: 'error', error, retry });
    }
    // Also after an error: an approval may turn out to be gone.
    setVersion((v) => v + 1);
    void refresh().catch(() => {});
  };

  const pullApproved = (accountId: string, days?: number) =>
    pull(
      accountId,
      (onProgress) => banks.pullApproved(accountId, onProgress, days),
      () => {
        setChosen(accountId);
        setStep({ kind: 'prompt' });
      },
    );

  const connect = async (accountId: string, again = false) => {
    setStep({ kind: 'connecting' });
    try {
      const next = await approvals.connect(accountId, { redirectUrl: approvalRedirectUrl(), language }, again);
      if (next.kind === 'redirect') location.assign(next.url);
      else setStep({ kind: 'choose', accountId, choices: next.choices });
    } catch (error) {
      setStep({ kind: 'error', error, retry: () => void connect(accountId, true) });
    }
  };

  // Pulled at once: some banks only give older transactions in the first minutes after the approval.
  const choose = async (accountId: string, bankAccount: string) => {
    try {
      await approvals.choose(accountId, bankAccount);
    } catch (error) {
      setStep({ kind: 'error', error });
      return;
    }
    await pullApproved(accountId);
  };

  // Back from the bank. The code can be used once, so this must not run again when React repeats effects.
  useEffect(() => {
    const back = approvals.available() ? takeApprovalReturn() : undefined;
    if (!back) return;
    setStep({ kind: 'connecting' });
    approvals.finish(back).then(
      ({ accountId, choices }) => (choices ? setStep({ kind: 'choose', accountId, choices }) : void pullApproved(accountId)),
      (error: unknown) => setStep({ kind: 'error', error }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [approvals]);

  const start = (form: HTMLFormElement) => {
    if (!status) return;
    const { accountId } = status;
    const f = new FormData(form);
    const credentials = {
      username: String(f.get('username') ?? '').trim(),
      password: String(f.get('password') ?? ''),
      clientId: String(f.get('client_id') ?? '').trim(),
      clientSecret: String(f.get('client_secret') ?? '').trim(),
    };
    form.reset();
    void pull(
      accountId,
      (onProgress) =>
        banks.pull(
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
          onProgress,
          daysBack,
        ),
      () => setStep({ kind: 'login' }),
    );
  };

  const onPull = () => {
    if (!status) return;
    if (status.method === 'login') setStep({ kind: 'login' });
    else if (status.approval === 'valid') void pullApproved(status.accountId, daysBack);
    else void connect(status.accountId);
  };

  const value = { available, open, connect: (accountId: string) => void connect(accountId), version };
  const busy = step.kind === 'running' || step.kind === 'tan' || step.kind === 'connecting';
  const title =
    step.kind === 'connecting' || step.kind === 'choose'
      ? t.bank.connectTitle
      : status
        ? t.bank.title(status.accountName)
        : t.common.pullTransactions;

  return (
    <Ctx.Provider value={value}>
      {children}
      {step.kind !== 'closed' && (
        <Modal title={title} onEscape={busy ? undefined : close}>
          <Body step={step} status={status} statuses={statuses} onAccount={setChosen} onAddAccount={() => { close(); navigate('/accounts'); }} daysBack={daysBack} onDaysBack={setDaysBack} onPull={onPull} onChoose={choose} onAskAgain={(id) => void connect(id, true)} onIgnore={ignore} onClose={close} onSubmit={start} />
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
  onAccount,
  onAddAccount,
  daysBack,
  onDaysBack,
  onPull,
  onChoose,
  onAskAgain,
  onIgnore,
  onClose,
  onSubmit,
}: {
  step: Step;
  status?: BankSyncStatus;
  statuses?: readonly BankSyncStatus[];
  onAccount: (accountId: string) => void;
  onAddAccount: () => void;
  daysBack?: number;
  onDaysBack: (days: number | undefined) => void;
  onPull: () => void;
  onChoose: (accountId: string, bankAccount: string) => void;
  onAskAgain: (accountId: string) => void;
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
            <p>{t.bank.noAccount}</p>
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
          <p>{status?.approval && status.approval !== 'valid' ? t.bank.needsApproval(status.accountName) : age(status, t)}</p>
          {(!status?.approval || status.approval === 'valid') && <Select
            label={t.bank.howFarBack}
            value={String(daysBack ?? '')}
            onChange={(v) => onDaysBack(v ? Number(v) : undefined)}
            options={[
              { value: '', label: status?.ageDays === null ? t.bank.defaultRange : t.bank.sinceLast },
              { value: '90', label: t.bank.months(3) },
              { value: '365', label: t.bank.months(12) },
              { value: '730', label: t.bank.months(24) },
              { value: '1095', label: t.bank.months(36) },
            ]}
          />}
          <div className="row end">
            <Button variant="text" onClick={onIgnore}>{t.bank.ignore}</Button>
            <Button disabled={!status} onClick={onPull}>
              {status?.approval === 'none' ? t.bank.connect : status?.approval === 'expired' ? t.bank.reconnect : t.bank.pullNow}
            </Button>
          </div>
        </>
      );
    case 'login':
      return <LoginForm onSubmit={onSubmit} onCancel={onClose} />;
    case 'connecting':
      return <Text as="p" muted role="status">{t.bank.connecting}</Text>;
    case 'choose':
      return <ChooseAccount choices={step.choices} onChoose={(id) => onChoose(step.accountId, id)} onAskAgain={() => onAskAgain(step.accountId)} onCancel={onClose} />;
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
            {step.retry && <Button onClick={step.retry}>{t.bank.tryAgain}</Button>}
          </div>
        </>
      );
    default:
      return null;
  }
};

const ChooseAccount = ({
  choices,
  onChoose,
  onAskAgain,
  onCancel,
}: {
  choices: readonly BankAccountChoice[];
  onChoose: (bankAccount: string) => void;
  onAskAgain: () => void;
  onCancel: () => void;
}) => {
  const { t } = useI18n();
  const [picked, setPicked] = useState(choices.find((c) => !c.problem)?.id ?? '');
  const label = (c: BankAccountChoice) => {
    const name = [c.name, c.iban && `…${c.iban.slice(-4)}`].filter(Boolean).join(' ');
    if (c.problem === 'taken') return t.bank.accountTaken(name);
    return c.problem === 'currency' ? t.bank.accountCurrency(name, c.currency ?? '') : name;
  };
  return (
    <>
      <Select
        label={t.bank.chooseAccount}
        placeholder={t.common.choose}
        value={picked}
        onChange={setPicked}
        options={choices.map((c) => ({ value: c.id, label: label(c), disabled: !!c.problem }))}
      />
      <div className="row end">
        <Button variant="text" onClick={onCancel}>{t.common.cancel}</Button>
        <Button variant="text" onClick={onAskAgain}>{t.bank.askAgain}</Button>
        <Button disabled={!picked} onClick={() => onChoose(picked)}>{t.bank.useAccount}</Button>
      </div>
    </>
  );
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
