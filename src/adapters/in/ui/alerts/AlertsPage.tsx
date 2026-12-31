import { Banner, Button, Card, Icon, IconButton, LimitList, type MeterTone, PageTitle, Select, Text, TextField } from '@kit';
import { useState, type FormEvent } from 'react';
import type { AlertLevel, AlertPeriod, AlertStatus } from '../../../../domain/categoryAlerts';
import { UNCATEGORIZED_ID, type Category } from '../../../../domain/category';
import { parseAmountToCents } from '../../../../domain/money';
import { categoryIcon } from '../common/categoryIcons';
import { categoryColor, categoryName } from '../common/colors';
import { dayLabel, eur } from '../common/format';
import { useAsync } from '../common/useAsync';
import { useServices } from '../ServicesContext';
import type { NewAlertInput } from '../../../../application/ports/in';

const PERIODS: { value: AlertPeriod; label: string }[] = [
  { value: 'month', label: 'Per month' },
  { value: 'week', label: 'Per week' },
];
const LEVEL_LABEL: Record<AlertLevel, string> = { ok: 'On track', warning: 'Close to limit', exceeded: 'Over limit' };
const LEVEL_TONE: Record<AlertLevel, MeterTone> = { ok: 'ok', warning: 'warning', exceeded: 'danger' };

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
  const [adding, setAdding] = useState(false);
  const closeForm = () => {
    setEditing(null);
    setAdding(false);
  };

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

  // Closest to its limit first.
  const list = [...(data?.status ?? [])].sort((a, b) => b.fraction - a.fraction);
  const showForm = adding || !!editing;

  return (
    <div className="page">
      <div className="page-head">
        <PageTitle>Category alerts</PageTitle>
        <Button variant={showForm ? 'outlined' : 'filled'} onClick={() => (showForm ? closeForm() : setAdding(true))}>
          {showForm ? 'Close' : <><Icon name="add" /> Add alert</>}
        </Button>
      </div>
      <Text muted>
        Set a spending limit per category for each week or month. You are warned when spending reaches the warning
        threshold, and flagged once the limit is passed. Refunds in the category count against spending.
      </Text>

      {state.status === 'error' && <Banner tone="error">Could not load alerts: {state.error.message}</Banner>}
      {error && <Banner tone="error">{error}</Banner>}
      {!data && <Card><Text muted>Loading…</Text></Card>}

      {data && (
        <>
          {showForm && (
            <AlertForm
              key={editing?.alert.id ?? 'new'}
              categories={data.categories}
              editing={editing}
              onCancel={closeForm}
              onSubmit={async (input) => {
                if (await run(() => alerts.save(input))) closeForm();
              }}
            />
          )}

          <Card title="Alerts">
            {list.length === 0 ? (
              <Text muted>No alerts yet.</Text>
            ) : (
              <LimitList
                items={list.map((s) => {
                  const { id, categoryId, limitCents, warnAt, period } = s.alert;
                  const left = limitCents - s.spentCents;
                  return {
                    key: id,
                    icon: categoryIcon(categoryId),
                    color: categoryColor(data.categories, categoryId),
                    title: categoryName(data.categories, categoryId),
                    meta: `This ${period} · ${dayLabel(s.from)} – ${dayLabel(s.to)}`,
                    tone: LEVEL_TONE[s.level],
                    status: LEVEL_LABEL[s.level],
                    fraction: s.fraction,
                    mark: { fraction: warnAt, label: `Warns at ${Math.round(warnAt * 100)}%` },
                    used: eur(s.spentCents),
                    limit: eur(limitCents),
                    usage: `${Math.round(s.fraction * 100)}% used · warns at ${Math.round(warnAt * 100)}%`,
                    remaining: left >= 0 ? `${eur(left)} left` : `${eur(-left)} over`,
                    actions: (
                      <>
                        <IconButton icon="edit" label="Edit alert" onClick={() => setEditing(s)} />
                        <IconButton icon="delete" label="Delete alert" onClick={() => run(() => alerts.remove(id))} />
                      </>
                    ),
                  };
                })}
              />
            )}
          </Card>
        </>
      )}
    </div>
  );
};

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
