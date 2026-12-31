import { Banner, Button, Card, FilterButton, IconButton, LinkButton, Select, Table, TBody, Td, TextField, TFoot, Th, THead, Tr } from '@kit';
import { Fragment, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import type { Expense } from '../../../../domain/expense';
import { contains } from '../../../../domain/period';
import { categoryName } from '../common/colors';
import { eur } from '../common/format';
import { PeriodPicker } from '../common/PeriodPicker';
import { useAsync } from '../common/useAsync';
import { usePeriod } from '../common/usePeriod';
import { useBankSync } from '../banksync/BankSync';
import { useServices } from '../ServicesContext';
import { CategoryForm } from './CategoryForm';
import { ExpenseForm } from './ExpenseForm';

type SortKey = 'date' | 'amount';
const SOURCES = [
  { value: '', label: 'All sources' },
  { value: 'manual', label: 'Manual' },
  { value: 'receipt', label: 'Scanned tickets' },
  { value: 'bank', label: 'Bank import' },
];

/** Descriptions often name the merchant already; only show it on its own when it adds something. */
const showsMerchant = (e: Expense) =>
  !!e.merchant && !e.description.toLowerCase().includes(e.merchant.toLowerCase());

export const TransactionsPage = () => {
  const { expenses, receipts } = useServices();
  const bankSync = useBankSync();
  const navigate = useNavigate();
  const [p, setP] = usePeriod();
  const [params, setParams] = useSearchParams();
  const category = params.get('category') ?? '';
  const [source, setSource] = useState('');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'date', desc: true });
  const [open, setOpen] = useState<string | null>(null);
  /** Phones only: the filters are always visible on wider screens. */
  const [showFilters, setShowFilters] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [showCategoryForm, setShowCategoryForm] = useState(false);

  const [state, reload] = useAsync(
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
    return data.items
      .filter((e) => contains(p, e.date))
      .filter((e) => !category || e.categoryId === category)
      .filter((e) => !source || (source === 'bank' ? e.source.startsWith('bank:') : e.source === source))
      .filter((e) => !q || `${e.description} ${e.merchant ?? ''}`.toLowerCase().includes(q))
      .sort((a, b) => {
        const d = sort.key === 'date' ? a.date.localeCompare(b.date) : a.amount.cents - b.amount.cents;
        return sort.desc ? -d : d;
      });
  }, [data, p, category, source, search, sort]);

  const setCategory = (c: string) =>
    setParams((prev) => {
      const q = new URLSearchParams(prev);
      if (c) q.set('category', c);
      else q.delete('category');
      return q;
    });
  const sortBy = (key: SortKey) => setSort((s) => ({ key, desc: s.key === key ? !s.desc : true }));
  const arrow = (key: SortKey) => (sort.key === key ? (sort.desc ? ' ↓' : ' ↑') : '');
  const total = rows.reduce((s, e) => s + e.amount.cents, 0);
  const categoryOptions = (data?.categories ?? []).map((c) => ({ value: c.id, label: c.name }));

  return (
    <div className="page">
      <div className={`tx-head ${showFilters ? 'filters-open' : ''}`}>
      <div className="page-head">
        <h1>Transactions</h1>
        <div className="row">
          {bankSync.available && (
            <Button variant="tonal" onClick={bankSync.open}>Pull transactions</Button>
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
          options={[{ value: '', label: 'All categories' }, ...(data?.categories ?? []).map((c) => ({ value: c.id, label: c.name }))]}
        />
        <Select aria-label="Source" value={source} onChange={setSource} options={SOURCES} />
        <Button variant="outlined" onClick={() => setShowCategoryForm((v) => !v)}>{showCategoryForm ? 'Close' : '+ Category'}</Button>
        </div>
        <div className="tx-add">
          <Button variant={showForm ? 'outlined' : 'filled'} onClick={() => setShowForm((v) => !v)}>{showForm ? 'Close' : '+ Add expense'}</Button>
        </div>
      </div>
      </div>

      {showCategoryForm && <CategoryForm onAdded={reload} />}
      {showForm && data && <ExpenseForm categories={data.categories} onAdded={reload} />}

      {state.status === 'error' && <Banner tone="error">Could not load transactions: {state.error.message}</Banner>}
      {!data && <Card><span className="muted">Loading…</span></Card>}

      {data && (
        <Card>
          {rows.length === 0 ? (
            <span className="muted">No transactions match these filters.</span>
          ) : (
            <div className="table-scroll tx-table">
              <Table>
                <THead>
                  <Tr>
                    <Th><LinkButton onClick={() => sortBy('date')}>Date{arrow('date')}</LinkButton></Th>
                    <Th>Description</Th>
                    <Th>Category</Th>
                    <Th numeric><LinkButton onClick={() => sortBy('amount')}>Amount{arrow('amount')}</LinkButton></Th>
                  </Tr>
                </THead>
                <TBody>
                  {rows.map((e) => {
                    const lines = data.lines.filter((l) => l.expenseId === e.id);
                    return (
                      <Fragment key={e.id}>
                        <Tr>
                          <Td>{e.date}</Td>
                          <Td>
                            <button
                              type="button"
                              className="desc-toggle"
                              title={e.description}
                              aria-expanded={open === e.id}
                              onClick={() => setOpen(open === e.id ? null : e.id)}
                            >
                              {showsMerchant(e) && <span className="desc-merchant">{e.merchant}</span>}
                              <span className="desc-text">{e.description}</span>
                              {lines.length > 0 && (
                                <span className="desc-items">{open === e.id ? '▾' : '▸'} {lines.length} items</span>
                              )}
                            </button>
                          </Td>
                          <Td>
                            <div className="row">
                            <Select
                              size="sm"
                              aria-label={`Category of ${e.description}`}
                              value={e.categoryId}
                              options={categoryOptions}
                              onChange={async (v) => {
                                await expenses.classify(e.id, v);
                                reload();
                              }}
                            />
                            <IconButton
                              label="Create a rule from this transaction"
                              onClick={() =>
                                navigate(`/rules?${new URLSearchParams({ pattern: e.merchant || e.description, ...(e.categoryId !== 'uncategorized' && { category: e.categoryId }) })}`)
                              }
                            >
                              ⚙
                            </IconButton>
                            </div>
                          </Td>
                          <Td numeric tone={e.amount.cents < 0 ? 'out' : 'in'}>{eur(e.amount.cents)}</Td>
                        </Tr>
                        {open === e.id &&
                          lines.map((l) => (
                            <Tr key={l.id} tone="sub">
                              <Td />
                              <Td><div className="desc-cell">{l.quantity ? `${l.quantity}× ` : ''}{l.description}</div></Td>
                              <Td muted>{categoryName(data.productCategories, l.productCategoryId)}</Td>
                              <Td numeric muted>{eur(l.amountCents)}</Td>
                            </Tr>
                          ))}
                      </Fragment>
                    );
                  })}
                </TBody>
                <TFoot>
                  <Tr>
                    <Td colSpan={3}>
                      {rows.length} transactions{category && ` in ${categoryName(data.categories, category)}`}
                    </Td>
                    <Td numeric tone={total < 0 ? 'out' : 'in'}>{eur(total)}</Td>
                  </Tr>
                </TFoot>
              </Table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
};
