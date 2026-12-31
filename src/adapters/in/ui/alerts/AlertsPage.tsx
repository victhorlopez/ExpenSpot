import { Banner, Button, Card, Icon, IconButton, LimitList, PageTitle, Select, Text, TextField } from '@kit';
import { useState, type FormEvent } from 'react';
import { ALL_SPENDING_ID, type AlertPeriod, type AlertStatus } from '../../../../domain/categoryAlerts';
import { kindOf, UNCATEGORIZED_ID, type Category } from '../../../../domain/category';
import { parseAmountToCents } from '../../../../domain/money';
import { useAsync } from '../common/useAsync';
import { useServices } from '../ServicesContext';
import { budgetItem } from './budgetItem';
import type { NewAlertInput } from '../../../../application/ports/in';

const PERIODS: { value: AlertPeriod; label: string }[] = [
  { value: 'month', label: 'Per month' },
  { value: 'week', label: 'Per week' },
];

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
        <PageTitle>Budgets</PageTitle>
        <Button variant={showForm ? 'outlined' : 'filled'} onClick={() => (showForm ? closeForm() : setAdding(true))}>
          {showForm ? 'Close' : <><Icon name="add" /> Add budget</>}
        </Button>
      </div>
      <Text muted>
        Set a spending limit per week or month, for one category or for everything you spend. Budgets close to or over
        their limit show on the Overview. Refunds lower the spending; transfers don't count.
      </Text>

      {state.status === 'error' && <Banner tone="error">Could not load budgets: {state.error.message}</Banner>}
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

          <Card>
            {list.length === 0 ? (
              <Text muted>No budgets yet.</Text>
            ) : (
              <LimitList
                items={list.map((s) => ({
                  ...budgetItem(s, data.categories),
                  actions: (
                    <>
                      <IconButton icon="edit" label="Edit budget" onClick={() => setEditing(s)} />
                      <IconButton icon="delete" label="Delete budget" onClick={() => run(() => alerts.remove(s.alert.id))} />
                    </>
                  ),
                }))}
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
    <Card title={a ? 'Edit budget' : 'New budget'}>
      <form className="form-grid" onSubmit={submit}>
        <Select
          label="For"
          placeholder="Choose…"
          value={categoryId}
          onChange={setCategoryId}
          options={[
            { value: ALL_SPENDING_ID, label: 'All spending' },
            ...categories
              .filter((c) => kindOf(c) === 'spend' && c.id !== UNCATEGORIZED_ID)
              .map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
        <Select label="Period" value={period} onChange={(v) => setPeriod(v as AlertPeriod)} options={PERIODS} />
        <TextField label="Limit (€)" inputMode="decimal" placeholder="e.g. 200" value={limit} onChange={(e) => setLimit(e.target.value)} required align="right" />
        <TextField label="Warn at (%)" type="number" min={1} max={100} value={warnAt} onChange={(e) => setWarnAt(e.target.value)} required align="right" />
        <Button type="submit" disabled={!valid}>{a ? 'Save' : 'Add budget'}</Button>
        {a && <Button type="button" variant="text" onClick={onCancel}>Cancel</Button>}
      </form>
    </Card>
  );
};
