import { Banner, Button, Card, Chip, FilterButton, Icon, LinkButton, PageTitle, Select, Text, TextField } from '@kit';
import { useCallback, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { flowOf, type Expense } from '../../../../domain/expense';
import { contains } from '../../../../domain/period';
import { labelKey } from '../../../../domain/spend';
import { categoryName } from '../common/colors';
import { PeriodPicker } from '../common/PeriodPicker';
import { useAsync } from '../common/useAsync';
import { usePeriod } from '../common/usePeriod';
import { useBankSync } from '../banksync/BankSync';
import { useServices } from '../ServicesContext';
import { CategoryForm } from './CategoryForm';
import { EditExpenseDialog } from './EditExpenseDialog';
import { ExpenseForm } from './ExpenseForm';
import { TransactionsTable, type Sort, type SortKey } from './TransactionsTable';

const SOURCES = [
  { value: '', label: 'All sources' },
  { value: 'manual', label: 'Manual' },
  { value: 'receipt', label: 'Scanned tickets' },
  { value: 'bank', label: 'Bank import' },
];

export const TransactionsPage = () => {
  const { expenses, receipts } = useServices();
  const bankSync = useBankSync();
  const navigate = useNavigate();
  const [p, setP] = usePeriod();
  const [params, setParams] = useSearchParams();
  const category = params.get('category') ?? '';
  /** Set by a click on a dashboard's biggest item or top merchant: only the spending with exactly that description or merchant. */
  const item = params.get('item') ?? '';
  const merchant = params.get('merchant') ?? '';
  const [source, setSource] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<Sort>({ key: 'date', desc: true });
  /** Phones only: the filters are always visible on wider screens. */
  const [showFilters, setShowFilters] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [state, reload, updateData] = useAsync(
    async () => {
      const [items, categories, lines, productCategories] = await Promise.all([
        expenses.list(),
        expenses.categories(),
        receipts.lines(),
        receipts.productCategories(),
      ]);
      return { items, categories, lines, productCategories };
    },
    [expenses, receipts, bankSync.version],
  );
  const data = state.data;

  const rows = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    const isSpend = (e: Expense) => flowOf(e, data.categories) === 'spend';
    return data.items
      .filter((e) => contains(p, e.date))
      .filter((e) => !item || (isSpend(e) && labelKey(e.description) === labelKey(item)))
      .filter((e) => !merchant || (isSpend(e) && labelKey(e.merchant ?? '') === labelKey(merchant)))
      .filter((e) => !category || e.categoryId === category)
      .filter((e) => !source || (source === 'bank' ? e.source.startsWith('bank:') : e.source === source))
      .filter((e) => !q || `${e.description} ${e.merchant ?? ''}`.toLowerCase().includes(q))
      .sort((a, b) => {
        const d = sort.key === 'date' ? a.date.localeCompare(b.date) : a.amount.cents - b.amount.cents;
        return sort.desc ? -d : d;
      });
  }, [data, p, item, merchant, category, source, search, sort]);

  const setCategory = (c: string) =>
    setParams((prev) => {
      const q = new URLSearchParams(prev);
      if (c) q.set('category', c);
      else q.delete('category');
      return q;
    });
  const showAll = () =>
    setParams((prev) => {
      const q = new URLSearchParams(prev);
      q.delete('item');
      q.delete('merchant');
      return q;
    });
  const only = [item, merchant].filter(Boolean).join(' · ');
  const sortBy = (key: SortKey) => setSort((s) => ({ key, desc: s.key === key ? !s.desc : true }));
  const total = rows.reduce((s, e) => s + e.amount.cents, 0);
  const categories = data?.categories;
  const categoryOptions = useMemo(() => (categories ?? []).map((c) => ({ value: c.id, label: c.name })), [categories]);

  /** Shows the new category at once; writing it to the spreadsheet carries on in the background. */
  const classify = useCallback(
    (id: string, categoryId: string) => {
      setSaveError(null);
      updateData((d) => ({ ...d, items: d.items.map((e) => (e.id === id ? { ...e, categoryId } : e)) }));
      expenses.classify(id, categoryId).catch((e: unknown) => {
        setSaveError((e as Error).message);
        reload(); // show what the app really holds
      });
    },
    [expenses, reload, updateData],
  );
  const createRule = useCallback(
    (e: Expense) =>
      navigate(`/rules?${new URLSearchParams({ pattern: e.merchant || e.description, ...(e.categoryId !== 'uncategorized' && { category: e.categoryId }) })}`),
    [navigate],
  );

  return (
    <div className="page">
      <div className={`tx-head ${showFilters ? 'filters-open' : ''}`}>
      <div className="page-head">
        <PageTitle>Transactions</PageTitle>
        <div className="row">
          {bankSync.available && (
            <div className="tx-pull">
              <Button variant="tonal" onClick={bankSync.open}><Icon name="refresh" /> Pull transactions</Button>
            </div>
          )}
          <PeriodPicker value={p} onChange={setP} />
        </div>
      </div>

      <div className="toolbar">
        <div className="grow">
          <TextField type="search" placeholder="Search description or merchant" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search" width="full" />
        </div>
        <div className="tx-filter-toggle">
          <FilterButton open={showFilters} count={(category ? 1 : 0) + (source ? 1 : 0)} onClick={() => setShowFilters((v) => !v)} />
        </div>
        <div className="tx-filters">
        <Select
          aria-label="Category"
          value={category}
          onChange={setCategory}
          options={[{ value: '', label: 'All categories' }, ...categoryOptions]}
        />
        <Select aria-label="Source" value={source} onChange={setSource} options={SOURCES} />
        <Button variant="outlined" onClick={() => setShowCategoryForm((v) => !v)}>{showCategoryForm ? 'Close' : <><Icon name="add" /> Category</>}</Button>
        </div>
        <div className="tx-add">
          <Button variant={showForm ? 'outlined' : 'filled'} onClick={() => setShowForm((v) => !v)}>{showForm ? 'Close' : <><Icon name="add" /> Add expense</>}</Button>
        </div>
      </div>
      </div>

      {only && (
        <div className="item-filter">
          <Chip>
            <Text lines={1} title={only}>Showing only {only}</Text>
            <LinkButton onClick={showAll}>Show all</LinkButton>
          </Chip>
        </div>
      )}
      {showCategoryForm && <CategoryForm onSaved={reload} />}
      {showForm && data && <ExpenseForm categories={data.categories} onAdded={reload} />}

      {state.status === 'error' && <Banner tone="error">Could not load transactions: {state.error.message}</Banner>}
      {saveError && <Banner tone="error">Could not save the category: {saveError}</Banner>}
      {!data && <Card><Text muted>Loading…</Text></Card>}

      {data && (
        <Card>
          {rows.length === 0 ? (
            <Text muted>No transactions match these filters.</Text>
          ) : (
            <TransactionsTable
              expenses={rows}
              lines={data.lines}
              categories={data.categories}
              categoryOptions={categoryOptions}
              productCategories={data.productCategories}
              sort={sort}
              onSort={sortBy}
              onClassify={classify}
              onCreateRule={createRule}
              onEdit={setEditing}
              footer={<>{rows.length} transactions{category && ` in ${categoryName(data.categories, category)}`}</>}
              totalCents={total}
            />
          )}
        </Card>
      )}
      {data && editing && (
        <EditExpenseDialog
          expense={editing}
          lineCount={data.lines.filter((l) => l.expenseId === editing.id).length}
          categoryOptions={categoryOptions}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </div>
  );
};
