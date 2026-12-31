import { Banner, Button, Card, Icon, IconButton, LimitList, PageTitle, Select, Text, TextField } from '@kit';
import { useState, type FormEvent } from 'react';
import { ALL_SPENDING_ID, type AlertPeriod, type AlertStatus } from '../../../../domain/categoryAlerts';
import { kindOf, UNCATEGORIZED_ID, type Category } from '../../../../domain/category';
import { parseAmountToCents } from '../../../../domain/money';
import { useAsync } from '../common/useAsync';
import { useI18n } from '../i18n/I18nContext';
import { useServices } from '../ServicesContext';
import { budgetItem } from './budgetItem';
import type { NewAlertInput } from '../../../../application/ports/in';

export const AlertsPage = () => {
  const { alerts, expenses } = useServices();
  const i18n = useI18n();
  const { t, errorText } = i18n;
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
      setError(errorText(e));
      return false;
    }
  };

  // Closest to its limit first.
  const list = [...(data?.status ?? [])].sort((a, b) => b.fraction - a.fraction);
  const showForm = adding || !!editing;

  return (
    <div className="page">
      <div className="page-head">
        <PageTitle>{t.nav.budgets}</PageTitle>
        <Button variant={showForm ? 'outlined' : 'filled'} onClick={() => (showForm ? closeForm() : setAdding(true))}>
          {showForm ? t.common.close : <><Icon name="add" /> {t.budgets.add}</>}
        </Button>
      </div>
      <Text muted>{t.budgets.intro}</Text>

      {state.status === 'error' && <Banner tone="error">{t.budgets.loadError(errorText(state.error))}</Banner>}
      {error && <Banner tone="error">{error}</Banner>}
      {!data && <Card><Text muted>{t.common.loading}</Text></Card>}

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
              <Text muted>{t.budgets.none}</Text>
            ) : (
              <LimitList
                items={list.map((s) => ({
                  ...budgetItem(s, data.categories, i18n),
                  actions: (
                    <>
                      <IconButton icon="edit" label={t.budgets.edit} onClick={() => setEditing(s)} />
                      <IconButton icon="delete" label={t.budgets.delete} onClick={() => run(() => alerts.remove(s.alert.id))} />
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
  const { t, categoryOptions } = useI18n();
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
    <Card title={a ? t.budgets.edit : t.budgets.new}>
      <form className="form-grid" onSubmit={submit}>
        <Select
          label={t.budgets.for}
          placeholder={t.common.choose}
          value={categoryId}
          onChange={setCategoryId}
          options={[
            { value: ALL_SPENDING_ID, label: t.budgets.allSpending },
            ...categoryOptions(categories.filter((c) => kindOf(c) === 'spend' && c.id !== UNCATEGORIZED_ID)),
          ]}
        />
        <Select
          label={t.common.period}
          value={period}
          onChange={(v) => setPeriod(v as AlertPeriod)}
          options={[
            { value: 'month', label: t.budgets.perMonth },
            { value: 'week', label: t.budgets.perWeek },
          ]}
        />
        <TextField label={t.budgets.limit} inputMode="decimal" placeholder={t.budgets.limitExample} value={limit} onChange={(e) => setLimit(e.target.value)} required align="right" />
        <TextField label={t.budgets.warnAt} type="number" min={1} max={100} value={warnAt} onChange={(e) => setWarnAt(e.target.value)} required align="right" />
        <Button type="submit" disabled={!valid}>{a ? t.common.save : t.budgets.add}</Button>
        {a && <Button type="button" variant="text" onClick={onCancel}>{t.common.cancel}</Button>}
      </form>
    </Card>
  );
};
