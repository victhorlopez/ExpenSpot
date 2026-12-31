// "Your comdirect data is X days old" popup: opens by itself when the data is stale
// (once per browser session) and from the "Pull from comdirect" button.
// Login fields are plain form fields with standard names so Bitwarden (or any
// password manager) can fill them; nothing typed here is stored.
import { Banner, Button, Card, Select, TextField } from '@kit';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { BankSyncStatus, ImportResult } from '../../../../application/ports/in';
import type { TanChallenge } from '../../../../application/ports/out';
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

type Step =
  | { kind: 'closed' }
  | { kind: 'prompt' }
  | { kind: 'login' }
  | { kind: 'running'; message: string }
  | { kind: 'tan'; challenge: TanChallenge; answer: (tan: string | undefined) => void; cancel: () => void }
  | { kind: 'done'; result: ImportResult }
  | { kind: 'error'; message: string };

export const BankSyncProvider = ({ children }: { children: ReactNode }) => {
  const { banks } = useServices();
  const connector = useMemo(() => banks.connectors().find((c) => c.supports.includes('api')), [banks]);
  const [status, setStatus] = useState<BankSyncStatus>();
  const [step, setStep] = useState<Step>({ kind: 'closed' });
  const [version, setVersion] = useState(0);
  /** Days of history to read; undefined continues from the last booking. */
  const [daysBack, setDaysBack] = useState<number>();

  const refresh = useCallback(async () => {
    if (!connector) return undefined;
    const s = await banks.status(connector.id);
    setStatus(s);
    return s;
  }, [banks, connector]);

  // Prompt once per browser session when the data is stale.
  useEffect(() => {
    refresh()
      .then((s) => s?.stale && sessionStorage.getItem(IGNORE_KEY) !== '1' && setStep({ kind: 'prompt' }))
      .catch(() => {});
  }, [refresh]);

  const open = useCallback(() => {
    void refresh().catch(() => {});
    setDaysBack(undefined);
    setStep({ kind: 'prompt' });
  }, [refresh]);

  const close = () => setStep({ kind: 'closed' });
  const ignore = () => {
    sessionStorage.setItem(IGNORE_KEY, '1');
    close();
  };

  const start = async (form: HTMLFormElement) => {
    if (!connector) return;
    const f = new FormData(form);
    const credentials = {
      username: String(f.get('username') ?? '').trim(),
      password: String(f.get('password') ?? ''),
      clientId: String(f.get('client_id') ?? '').trim(),
      clientSecret: String(f.get('client_secret') ?? '').trim(),
    };
    form.reset();
    setStep({ kind: 'running', message: 'Starting…' });
    try {
      const result = await banks.pull(
        connector.id,
        credentials,
        (challenge) =>
          new Promise((resolve, reject) =>
            setStep({
              kind: 'tan',
              challenge,
              answer: (tan) => (setStep({ kind: 'running', message: 'Confirming TAN…' }), resolve(tan)),
              cancel: () => reject(new Error('TAN cancelled.')),
            }),
          ),
        (message) => setStep({ kind: 'running', message }),
        daysBack,
      );
      setStep({ kind: 'done', result });
      setVersion((v) => v + 1);
      void refresh();
    } catch (e) {
      setStep({ kind: 'error', message: (e as Error).message });
    }
  };

  const value = useMemo(() => ({ available: connector?.displayName, open, version }), [connector, open, version]);
  const busy = step.kind === 'running' || step.kind === 'tan';

  return (
    <Ctx.Provider value={value}>
      {children}
      {connector && step.kind !== 'closed' && (
        <div
          className="modal-backdrop"
          onKeyDown={(e) => e.key === 'Escape' && !busy && close()}
        >
          <div className="modal" role="dialog" aria-modal="true" aria-label={`Pull from ${connector.displayName}`}>
            <Card title={`Pull from ${connector.displayName}`}>
              <Body step={step} status={status} name={connector.displayName} daysBack={daysBack} onDaysBack={setDaysBack} onPull={() => setStep({ kind: 'login' })} onIgnore={ignore} onClose={close} onSubmit={start} />
            </Card>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
};

const age = (s: BankSyncStatus | undefined, name: string) => {
  if (!s) return 'Checking…';
  if (s.ageDays === null) return `Your ${name} data has never been pulled. The first pull fetches the last 12 months.`;
  if (s.ageDays === 0) return `Your ${name} data was pulled today.`;
  return `Your ${name} data is ${s.ageDays} day${s.ageDays === 1 ? '' : 's'} old.`;
};

const Body = ({
  step,
  status,
  name,
  daysBack,
  onDaysBack,
  onPull,
  onIgnore,
  onClose,
  onSubmit,
}: {
  step: Step;
  status?: BankSyncStatus;
  name: string;
  daysBack?: number;
  onDaysBack: (days: number | undefined) => void;
  onPull: () => void;
  onIgnore: () => void;
  onClose: () => void;
  onSubmit: (form: HTMLFormElement) => void;
}) => {
  switch (step.kind) {
    case 'prompt':
      return (
        <>
          <p>{age(status, name)}</p>
          <Select
            label="How far back"
            value={String(daysBack ?? '')}
            onChange={(v) => onDaysBack(v ? Number(v) : undefined)}
            options={[
              { value: '', label: status?.ageDays === null ? 'Default (12 months)' : 'Since the last booking' },
              { value: '365', label: '12 months' },
              { value: '730', label: '24 months' },
              { value: '1095', label: '36 months' },
            ]}
          />
          <div className="row end">
            <Button variant="text" onClick={onIgnore}>Ignore</Button>
            <Button onClick={onPull}>Pull now</Button>
          </div>
        </>
      );
    case 'login':
      return <LoginForm onSubmit={onSubmit} onCancel={onClose} />;
    case 'running':
      return <p className="muted" role="status">{step.message}</p>;
    case 'tan':
      return <TanStep step={step} />;
    case 'done':
      return (
        <>
          <p>
            {step.result.imported} new transaction{step.result.imported === 1 ? '' : 's'}, {step.result.skippedDuplicates} already known
            {step.result.matchedTickets > 0 &&
              ` ${step.result.matchedTickets} matched a scanned ticket and ${step.result.matchedTickets === 1 ? 'was' : 'were'} merged with it.`}
          </p>
          <div className="row end"><Button onClick={onClose}>Close</Button></div>
        </>
      );
    case 'error':
      return (
        <>
          <Banner tone="error">{step.message}</Banner>
          <div className="row end">
            <Button variant="text" onClick={onClose}>Close</Button>
            <Button onClick={onPull}>Try again</Button>
          </div>
        </>
      );
    default:
      return null;
  }
};

/** Field names match a Bitwarden login item: username, password, and custom fields client_id / client_secret. */
const LoginForm = ({ onSubmit, onCancel }: { onSubmit: (f: HTMLFormElement) => void; onCancel: () => void }) => {
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    onSubmit(e.currentTarget);
  };
  return (
    <form className="modal-form" onSubmit={submit} autoComplete="on">
      <TextField label="Zugangsnummer" id="username" name="username" autoComplete="username" required width="full" />
      <TextField label="PIN" id="password" name="password" type="password" autoComplete="current-password" required width="full" />
      <details>
        <summary className="muted small">client_id / client_secret (leave empty if stored in the relay)</summary>
        <TextField label="client_id" id="client_id" name="client_id" autoComplete="off" width="full" />
        <TextField label="client_secret" id="client_secret" name="client_secret" type="password" autoComplete="off" width="full" />
      </details>
      <p className="muted small">
        Zugangsnummer and PIN are used only for this pull and never stored. An empty client_id / client_secret is
        filled in by your relay script from its Script Properties.
      </p>
      <div className="row end">
        <Button variant="text" type="button" onClick={onCancel}>Cancel</Button>
        <Button type="submit">Log in</Button>
      </div>
    </form>
  );
};

const TanStep = ({ step }: { step: Extract<Step, { kind: 'tan' }> }) => {
  const input = useRef<HTMLInputElement>(null);
  const { challenge } = step;
  if (challenge.kind === 'push')
    return (
      <>
        <p>Approve the login in your comdirect app, then continue.</p>
        <div className="row end">
          <Button variant="text" onClick={step.cancel}>Cancel</Button>
          <Button onClick={() => step.answer(undefined)}>I approved it</Button>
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
        <img className="phototan" src={challenge.image} alt="photoTAN graphic: scan it with the comdirect app" />
      ) : (
        <p>Enter the TAN sent to your phone.</p>
      )}
      <TextField ref={input} label="TAN" name="tan" inputMode="numeric" autoComplete="one-time-code" required autoFocus width="full" />
      <div className="row end">
        <Button variant="text" type="button" onClick={step.cancel}>Cancel</Button>
        <Button type="submit">Confirm</Button>
      </div>
    </form>
  );
};
