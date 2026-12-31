import { Banner, Button, Card, IconButton, ItemList, LinkButton, PageTitle, SegmentedButtons, Select, Text, TextField } from '@kit';
import { useCallback, useEffect, useMemo, useState, type ComponentProps, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { ruleMatches, type BackfillChange, type BackfillScope, type CategoryRule, type RuleField, type RuleMatch } from '../../domain/categoryRules';
import type { Category } from '../../domain/category';
import type { Expense } from '../../domain/expense';
import { categoryIcon } from '../common/categoryIcons';
import { categoryColor } from '../common/colors';
import { useAsync } from '../../../shared/ui/common/useAsync';
import { useI18n } from '../i18n/useI18n';
import { useServices } from '../ServicesContext';
import { sortExpenses, useExpenseSort } from '../transactions/expenseSort';
import { TransactionsTable } from '../transactions/TransactionsTable';

const MATCHES: readonly RuleMatch[] = ['contains', 'startsWith', 'equals', 'regex'];
const FIELDS: readonly RuleField[] = ['any', 'description', 'merchant'];
/** How many matches of a new rule show before "Show all", so that the rules below stay near. */
const FIRST_MATCHES = 5;

/** What the transactions table needs besides the transactions. */
type TableData = Pick<ComponentProps<typeof TransactionsTable>, 'lines' | 'accounts' | 'categories' | 'productCategories'>;

export const RulesPage = () => {
  const { accounts, rules, expenses, receipts } = useServices();
  const { t, errorText, categoryName } = useI18n();
  const describeCondition = (r: Pick<CategoryRule, 'field' | 'match'>) =>
    `${t.rules.field[r.field] ?? r.field} ${t.rules.match[r.match] ?? r.match}`;
  const [state, reload] = useAsync(
    async () => {
      const [list, categories, items, lines, productCategories, accountList] = await Promise.all([
        rules.list(),
        expenses.categories(),
        expenses.list(),
        receipts.lines(),
        receipts.productCategories(),
        accounts.list(),
      ]);
      return { list, items, categories, table: { lines, accounts: accountList, categories, productCategories } };
    },
    [accounts, rules, expenses, receipts],
  );
  const data = state.data;
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
      setError(null);
      reload();
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <PageTitle>{t.rules.title}</PageTitle>
      </div>
      <Text muted>{t.rules.intro}</Text>

      {state.status === 'error' && <Banner tone="error">{t.rules.loadError(errorText(state.error))}</Banner>}
      {error && <Banner tone="error">{error}</Banner>}
      {!data && <Card><Text muted>{t.common.loading}</Text></Card>}

      {data && (
        <>
          <RuleForm items={data.items} categories={data.categories} table={data.table} onSubmit={(input) => run(() => rules.add(input))} />

          <Card title={t.nav.rules}>
            {data.list.length === 0 ? (
              <Text muted>{t.rules.none}</Text>
            ) : (
              <ItemList
                numbered
                divided
                items={data.list.map((r, i) => {
                  const matches = data.items.filter((e) => ruleMatches(r, e)).length;
                  const category = categoryName(data.categories, r.categoryId);
                  return {
                    key: r.id,
                    icon: categoryIcon(r.categoryId),
                    color: categoryColor(data.categories, r.categoryId),
                    title: <>{r.pattern} <Text muted>→ {category}</Text></>,
                    meta: (
                      <>
                        <span>{describeCondition(r)}</span>
                        <span>{t.rules.matches(matches)}</span>
                      </>
                    ),
                    tooltip: `${describeCondition(r)} “${r.pattern}” → ${category}`,
                    actions: (
                      <>
                        <IconButton icon="up" label={t.rules.moveUp} disabled={i === 0} onClick={() => run(() => rules.move(r.id, 'up'))} />
                        <IconButton icon="down" label={t.rules.moveDown} disabled={i === data.list.length - 1} onClick={() => run(() => rules.move(r.id, 'down'))} />
                        <IconButton icon="delete" label={t.rules.delete} onClick={() => run(() => rules.remove(r.id))} />
                      </>
                    ),
                  };
                })}
              />
            )}
          </Card>

          <Backfill
            items={data.items}
            categories={data.categories}
            table={data.table}
            version={data.list}
            onApplied={reload}
          />
        </>
      )}
    </div>
  );
};

const RuleForm = ({
  items,
  categories,
  table,
  onSubmit,
}: {
  items: Expense[];
  categories: Category[];
  table: TableData;
  onSubmit: (input: { field: RuleField; match: RuleMatch; pattern: string; categoryId: string }) => Promise<void>;
}) => {
  const { rules } = useServices();
  const { t, categoryOptions, categoryName } = useI18n();
  const [params, setParams] = useSearchParams();
  const [field, setField] = useState<RuleField>('any');
  const [match, setMatch] = useState<RuleMatch>('contains');
  const [pattern, setPattern] = useState(params.get('pattern') ?? '');
  const [categoryId, setCategoryId] = useState(params.get('category') ?? '');
  const [preview, setPreview] = useState<Expense[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [sort, sortBy] = useExpenseSort();

  // Prefill from "Create rule" on the Transactions page, once.
  useEffect(() => {
    if (params.has('pattern') || params.has('category'))
      setParams((p) => { const q = new URLSearchParams(p); q.delete('pattern'); q.delete('category'); return q; }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let live = true;
    const t = setTimeout(() => rules.matches({ field, match, pattern }).then((m) => live && setPreview(m)), 200);
    return () => { live = false; clearTimeout(t); };
    // The matches show their category, so they are read again when the transactions change.
  }, [rules, field, match, pattern, items]);
  useEffect(() => setShowAll(false), [field, match, pattern]);

  const sorted = useMemo(() => sortExpenses(preview, sort), [preview, sort]);
  const renderCategory = useCallback((e: Expense) => <Text muted>{categoryName(categories, e.categoryId)}</Text>, [categories, categoryName]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    await onSubmit({ field, match, pattern, categoryId });
    setPattern('');
  };

  return (
    <Card title={t.rules.new}>
      <form className="form-grid roomy" onSubmit={submit}>
        <Select label={t.rules.if} value={field} onChange={(v) => setField(v as RuleField)} options={FIELDS.map((f) => ({ value: f, label: t.rules.field[f] }))} />
        <Select label={t.rules.condition} value={match} onChange={(v) => setMatch(v as RuleMatch)} options={MATCHES.map((m) => ({ value: m, label: t.rules.match[m] }))} />
        <TextField label={t.rules.text} placeholder={t.rules.textExample} value={pattern} onChange={(e) => setPattern(e.target.value)} required width="full" />
        <Select
          label={t.rules.thenCategory}
          placeholder={t.common.choose}
          value={categoryId}
          onChange={setCategoryId}
          options={categoryOptions(categories)}
        />
        <Button type="submit" disabled={!pattern.trim() || !categoryId}>{t.rules.add}</Button>
      </form>
      {pattern.trim() && (preview.length === 0 ? (
        <Text muted>{t.rules.preview(0)}</Text>
      ) : (
        <TransactionsTable
          {...table}
          expenses={showAll ? sorted : sorted.slice(0, FIRST_MATCHES)}
          sort={sort}
          onSort={sortBy}
          renderCategory={renderCategory}
          footer={
            <div className="row">
              {t.rules.preview(preview.length)}
              {!showAll && preview.length > FIRST_MATCHES && <LinkButton onClick={() => setShowAll(true)}>{t.transactions.showAll}</LinkButton>}
            </div>
          }
          totalCents={preview.reduce((s, e) => s + e.amount.cents, 0)}
        />
      ))}
    </Card>
  );
};

const Backfill = ({
  items,
  categories,
  table,
  version,
  onApplied,
}: {
  items: Expense[];
  categories: Category[];
  table: TableData;
  version: unknown;
  onApplied: () => void;
}) => {
  const { rules } = useServices();
  const { t, categoryName } = useI18n();
  const [scope, setScope] = useState<BackfillScope>('uncategorized');
  const [changes, setChanges] = useState<BackfillChange[] | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [sort, sortBy] = useExpenseSort();
  const changeOf = useMemo(() => new Map(changes?.map((c) => [c.expenseId, c])), [changes]);
  /** With the category they would get, for its icon. */
  const changed = useMemo(() => {
    const found = items.flatMap((e) => {
      const change = changeOf.get(e.id);
      return change ? [{ ...e, categoryId: change.to }] : [];
    });
    return sortExpenses(found, sort);
  }, [items, changeOf, sort]);
  const renderCategory = useCallback(
    (e: Expense) => {
      const change = changeOf.get(e.id);
      return change && (
        <div className="tx-change">
          <div><Text muted>{categoryName(categories, change.from)} →</Text> {categoryName(categories, change.to)}</div>
          <Text muted small>{t.rules.source[change.source]}</Text>
        </div>
      );
    },
    [changeOf, categories, categoryName, t],
  );

  // A stale preview would apply the wrong changes: drop it when rules or scope change.
  useEffect(() => setChanges(null), [scope, version]);

  const apply = async () => {
    const n = await rules.backfill(scope);
    setChanges(null);
    setDone(t.rules.updated(n));
    onApplied();
  };

  return (
    <Card
      title={t.rules.backfill}
      actions={<Button variant="tonal" onClick={async () => { setDone(null); setChanges(await rules.previewBackfill(scope)); }}>{t.rules.showPreview}</Button>}
    >
      <SegmentedButtons
        aria-label={t.rules.whichTransactions}
        value={scope}
        onChange={(v) => setScope(v as BackfillScope)}
        options={[
          { value: 'uncategorized', label: t.rules.onlyUncategorized },
          { value: 'all', label: t.rules.all },
        ]}
      />
      <Text muted>
        {scope === 'uncategorized' ? t.rules.uncategorizedHint : t.rules.allHint}
      </Text>
      {done && <Banner>{done}</Banner>}
      {changes && changes.length === 0 && <Text muted>{t.rules.noChanges}</Text>}
      {changes && changes.length > 0 && (
        <>
          <TransactionsTable
            {...table}
            expenses={changed}
            sort={sort}
            onSort={sortBy}
            renderCategory={renderCategory}
            footer={t.transactions.count(changed.length)}
            totalCents={changed.reduce((s, e) => s + e.amount.cents, 0)}
          />
          <div className="row end">
            <Button onClick={apply}>{t.rules.apply(changes.length)}</Button>
          </div>
        </>
      )}
    </Card>
  );
};
