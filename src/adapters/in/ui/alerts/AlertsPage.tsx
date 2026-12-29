import { Banner, Button, Card, IconButton, Select, Table, TBody, Td, TextField, Th, THead, Tr } from '@kit';
import { useState, type FormEvent } from 'react';
import type { AlertLevel, AlertPeriod, AlertStatus } from '../../../../domain/categoryAlerts';
import { UNCATEGORIZED_ID, type Category } from '../../../../domain/category';
import { parseAmountToCents } from '../../../../domain/money';
import { categoryName } from '../common/colors';
import { dayLabel, eur } from '../common/format';
import { useAsync } from '../common/useAsync';
import { useServices } from '../ServicesContext';
import type { NewAlertInput } from '../../../../application/ports/in';

const PERIODS: { value: AlertPeriod; label: string }[] = [
  { value: 'month', label: 'Per month' },
  { value: 'week', label: 'Per week' },
];
const LEVEL_LABEL: Record<AlertLevel, string> = { ok: 'On track', warning: 'Close to limit', exceeded: 'Over limit' };
const LEVEL_COLOR: Record<AlertLevel, string> = {
  ok: 'var(--md-sys-color-primary)',
  warning: 'var(--md-sys-color-tertiary, #b26a00)',
  exceeded: 'var(--md-sys-color-error)',
};

export const AlertsPage = () => {
  const { alerts, expenses } = useServices();
  const [state, reload] = useAsync(
    async () => {
      const [status, categories] = await Promise.all([alerts.status(), expenses.categories()]);
      return { status, categories };
    },
    [alerts, expenses],
  );
  const data = state.data;
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AlertStatus | null>(null);

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
      setError(null);
      reload();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  };

  const triggered = data?.status.filter((s) => s.level !== 'ok') ?? [];

  return (
    <div className="page">
      <div className="page-head">
        <h1>Category alerts</h1>
      </div>
      <span className="muted">
        Set a spending limit per category for each week or month. You are warned when spending reaches the warning
        threshold, and flagged once the limit is passed. Refunds in the category count against spending.
      </span>

      {state.status === 'error' && <Banner tone="error">Could not load alerts: {state.error.message}</Banner>}
      {error && <Banner tone="error">{error}</Banner>}
      {!data && <Card><span className="muted">Loading…</span></Card>}

      {data && (
        <>
          {triggered.map((s) => (
            <Banner key={s.alert.id} tone={s.level === 'exceeded' ? 'error' : 'warning'}>
              {categoryName(data.categories, s.alert.categoryId)}: {eur(s.spentCents)} of {eur(s.alert.limitCents)} this{' '}
              {s.alert.period} ({Math.round(s.fraction * 100)}%)
              {s.level === 'exceeded' ? ` — ${eur(s.spentCents - s.alert.limitCents)} over.` : '.'}
            </Banner>
          ))}

          <AlertForm
            key={editing?.alert.id ?? 'new'}
            categories={data.categories}
            editing={editing}
            onCancel={() => setEditing(null)}
            onSubmit={async (input) => {
              if (await run(() => alerts.save(input))) setEditing(null);
            }}
          />

          <Card title="Alerts">
            {data.status.length === 0 ? (
              <span className="muted">No alerts yet.</span>
            ) : (
              <div className="table-scroll">
                <Table>
                  <THead>
                    <Tr>
                      <Th>Category</Th>
                      <Th>Period</Th>
                      <Th>Progress</Th>
                      <Th numeric>Spent</Th>
                      <Th numeric>Limit</Th>
                      <Th>Status</Th>
                      <Th />
                    </Tr>
                  </THead>
                  <TBody>
                    {data.status.map((s) => (
                      <Tr key={s.alert.id} tone={s.level === 'ok' ? undefined : 'highlight'}>
                        <Td>{categoryName(data.categories, s.alert.categoryId)}</Td>
                        <Td muted>{dayLabel(s.from)} – {dayLabel(s.to)}</Td>
                        <Td><Progress status={s} /></Td>
                        <Td numeric>{eur(s.spentCents)}</Td>
                        <Td numeric muted>{eur(s.alert.limitCents)}</Td>
                        <Td>{LEVEL_LABEL[s.level]}</Td>
                        <Td>
                          <div className="row end">
                            <IconButton label="Edit alert" onClick={() => setEditing(s)}>✎</IconButton>
                            <IconButton label="Delete alert" onClick={() => run(() => alerts.remove(s.alert.id))}>✕</IconButton>
                          </div>
                        </Td>
                      </Tr>
                    ))}
                  </TBody>
                </Table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
};

const Progress = ({ status: s }: { status: AlertStatus }) => (
  <div
    role="meter"
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={Math.round(s.fraction * 100)}
    aria-label={`${Math.round(s.fraction * 100)}% of limit`}
    style={{ position: 'relative', width: '8rem', height: '0.5rem', borderRadius: 999, background: 'var(--hover, #eee)' }}
  >
    <div
      style={{
        width: `${Math.min(100, s.fraction * 100)}%`,
        height: '100%',
        borderRadius: 999,
        background: LEVEL_COLOR[s.level],
      }}
    />
    <div
      title="Warning threshold"
      style={{ position: 'absolute', top: -2, bottom: -2, left: `${s.alert.warnAt * 100}%`, width: 2, background: 'currentColor', opacity: 0.4 }}
    />
  </div>
);

const AlertForm = ({
  categories,
  editing,
  onSubmit,
  onCancel,
}: {
  categories: Category[];
  editing: AlertStatus | null;
  onSubmit: (input: NewAlertInput) => Promise<void>;
  onCancel: () => void;
}) => {
  const a = editing?.alert;
  const [categoryId, setCategoryId] = useState(a?.categoryId ?? '');
  const [period, setPeriod] = useState<AlertPeriod>(a?.period ?? 'month');
  const [limit, setLimit] = useState(a ? String(a.limitCents / 100) : '');
  const [warnAt, setWarnAt] = useState(String(Math.round((a?.warnAt ?? 0.8) * 100)));
  const limitCents = parseAmountToCents(limit);
  const warn = Number(warnAt);
  const valid = !!categoryId && limitCents !== null && limitCents > 0 && warn > 0 && warn <= 100;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    await onSubmit({ id: a?.id, categoryId, period, limitCents: Math.abs(limitCents!), warnAt: warn / 100 });
  };

  return (
    <Card title={a ? 'Edit alert' : 'New alert'}>
      <form className="form-grid" onSubmit={submit}>
        <Select
          label="Category"
          placeholder="Choose…"
          value={categoryId}
          onChange={setCategoryId}
          options={categories
            .filter((c) => c.id !== 'income' && c.id !== UNCATEGORIZED_ID)
            .map((c) => ({ value: c.id, label: c.name }))}
        />
        <Select label="Period" value={period} onChange={(v) => setPeriod(v as AlertPeriod)} options={PERIODS} />
        <TextField label="Limit (€)" inputMode="decimal" placeholder="e.g. 200" value={limit} onChange={(e) => setLimit(e.target.value)} required align="right" />
        <TextField label="Warn at (%)" type="number" min={1} max={100} value={warnAt} onChange={(e) => setWarnAt(e.target.value)} required align="right" />
        <Button type="submit" disabled={!valid}>{a ? 'Save' : 'Add alert'}</Button>
        {a && <Button type="button" variant="text" onClick={onCancel}>Cancel</Button>}
      </form>
    </Card>
  );
};
