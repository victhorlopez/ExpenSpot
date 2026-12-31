import { Banner, Button, Card, Chip, FilterButton, Icon, IconButton, LinkButton, PageTitle, Select, Text, TextField } from '@kit';
import { useCallback, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { flowOf, type Expense } from '../../domain/expense';
import { contains } from '../../domain/period';
import { labelKey } from '../../domain/spend';
import { PeriodPicker } from '../common/PeriodPicker';
import { useAsync } from '../../../shared/ui/common/useAsync';
import { usePeriod } from '../common/usePeriod';
import { useBankSync } from '../banksync/BankSync';
import { useI18n } from '../i18n/useI18n';
import { useServices } from '../ServicesContext';
import { CategoryForm } from './CategoryForm';
import { EditExpenseDialog } from './EditExpenseDialog';
import { ExpenseForm } from './ExpenseForm';
import { sortExpenses, useExpenseSort } from './expenseSort';
import { TransactionsTable } from './TransactionsTable';

/** Filter value for transactions without an account. */
const NO_ACCOUNT = '__none__';

export const TransactionsPage = () => {
  const { accounts, expenses, receipts } = useServices();
  const bankSync = useBankSync();
  const i18n = useI18n();
  const { t, errorText, categoryName, storedText } = i18n;
  const navigate = useNavigate();
  const [p, setP] = usePeriod();
  const [params, setParams] = useSearchParams();
  const category = params.get('category') ?? '';
  /** Set by a click on a dashboard's biggest item or top merchant: only the spending with exactly that description or merchant. */
  const item = params.get('item') ?? '';
  const merchant = params.get('merchant') ?? '';
  const [source, setSource] = useState('');
  const [account, setAccount] = useState('');
  const [search, setSearch] = useState('');
  const [sort, sortBy] = useExpenseSort();
  /** Phones only: the filters are always visible on wider screens. */
  const [showFilters, setShowFilters] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [saveError, setSaveError] = useState<unknown>(null);

  const [state, reload, updateData] = useAsync(
    async () => {
      const [items, categories, lines, productCategories, accountList] = await Promise.all([
        expenses.list(),
        expenses.categories(),
        receipts.lines(),
        receipts.productCategories(),
        accounts.list(),
      ]);
      return { items, categories, lines, productCategories, accounts: accountList };
    },
    [accounts, expenses, receipts, bankSync.version],
  );
  const data = state.data;

  const rows = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    const isSpend = (e: Expense) => flowOf(e, data.categories) === 'spend';
    const found = data.items
      .filter((e) => contains(p, e.date))
      .filter((e) => !item || (isSpend(e) && labelKey(e.description) === labelKey(item)))
      .filter((e) => !merchant || (isSpend(e) && labelKey(e.merchant ?? '') === labelKey(merchant)))
      .filter((e) => !category || e.categoryId === category)
      .filter((e) => !source || (source === 'bank' ? e.source.startsWith('bank:') : e.source === source))
      .filter((e) => !account || (e.accountId ?? NO_ACCOUNT) === account)
      .filter((e) => !q || `${e.description} ${storedText(e.description)} ${storedText(e.merchant ?? '')}`.toLowerCase().includes(q));
    return sortExpenses(found, sort);
  }, [data, p, item, merchant, category, source, account, search, sort, storedText]);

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
  const only = [item, merchant].filter(Boolean).map(storedText).join(' · ');
  const total = rows.reduce((s, e) => s + e.amount.cents, 0);
  const categories = data?.categories;
  const categoryOptions = useMemo(() => i18n.categoryOptions(categories ?? []), [categories, i18n]);

  /** Shows the new category at once; writing it to the spreadsheet carries on in the background. */
  const classify = useCallback(
    (id: string, categoryId: string) => {
      setSaveError(null);
      updateData((d) => ({ ...d, items: d.items.map((e) => (e.id === id ? { ...e, categoryId } : e)) }));
      expenses.classify(id, categoryId).catch((e: unknown) => {
        setSaveError(e);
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
  const renderCategory = useCallback(
    (e: Expense) => (
      <div className="row">
        <Select
          size="sm"
          aria-label={t.common.categoryOf(storedText(e.description))}
          value={e.categoryId}
          options={categoryOptions}
          onChange={(v) => classify(e.id, v)}
        />
        <IconButton icon="wand" label={t.transactions.createRule} onClick={() => createRule(e)} />
        <IconButton icon="edit" label={t.transactions.editOrDelete} onClick={() => setEditing(e)} />
      </div>
    ),
    [t, storedText, categoryOptions, classify, createRule],
  );

  return (
    <div className="page">
      <div className={`tx-head ${showFilters ? 'filters-open' : ''}`}>
      <div className="page-head">
        <PageTitle>{t.nav.transactions}</PageTitle>
        <div className="row">
          {bankSync.available && (
            <div className="tx-pull">
              <Button variant="tonal" onClick={bankSync.open}><Icon name="refresh" /> {t.common.pullTransactions}</Button>
            </div>
          )}
          <PeriodPicker value={p} onChange={setP} />
        </div>
      </div>

      <div className="toolbar">
        <div className="grow">
          <TextField type="search" placeholder={t.transactions.searchHint} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t.transactions.search} width="full" />
        </div>
        <div className="tx-filter-toggle">
          <FilterButton label={t.transactions.filters} open={showFilters} count={(category ? 1 : 0) + (source ? 1 : 0) + (account ? 1 : 0)} onClick={() => setShowFilters((v) => !v)} />
        </div>
        <div className="tx-filters">
        <Select
          aria-label={t.common.category}
          value={category}
          onChange={setCategory}
          options={[{ value: '', label: t.transactions.allCategories }, ...categoryOptions]}
        />
        <Select
          aria-label={t.transactions.source}
          value={source}
          onChange={setSource}
          options={[
            { value: '', label: t.transactions.allSources },
            { value: 'manual', label: t.transactions.manual },
            { value: 'receipt', label: t.transactions.scannedTickets },
            { value: 'bank', label: t.transactions.bankImport },
          ]}
        />
        {data && data.accounts.length > 0 && (
          <Select
            aria-label={t.transactions.account}
            value={account}
            onChange={setAccount}
            options={[
              { value: '', label: t.transactions.allAccounts },
              ...data.accounts.map((a) => ({ value: a.id, label: a.name })),
              { value: NO_ACCOUNT, label: t.transactions.noAccount },
            ]}
          />
        )}
        <Button variant="outlined" onClick={() => setShowCategoryForm((v) => !v)}>{showCategoryForm ? t.common.close : <><Icon name="add" /> {t.common.category}</>}</Button>
        </div>
        <div className="tx-add">
          <Button variant={showForm ? 'outlined' : 'filled'} onClick={() => setShowForm((v) => !v)}>{showForm ? t.common.close : <><Icon name="add" /> {t.transactions.addExpense}</>}</Button>
        </div>
      </div>
      </div>

      {only && (
        <div className="item-filter">
          <Chip>
            <Text lines={1} title={only}>{t.transactions.showingOnly(only)}</Text>
            <LinkButton onClick={showAll}>{t.transactions.showAll}</LinkButton>
          </Chip>
        </div>
      )}
      {showCategoryForm && <CategoryForm onSaved={reload} />}
      {showForm && data && <ExpenseForm categories={data.categories} accounts={data.accounts} onAdded={reload} />}

      {state.status === 'error' && <Banner tone="error">{t.transactions.loadError(errorText(state.error))}</Banner>}
      {saveError !== null && <Banner tone="error">{t.transactions.saveError(errorText(saveError))}</Banner>}
      {!data && <Card><Text muted>{t.common.loading}</Text></Card>}

      {data && (
        <Card>
          {rows.length === 0 ? (
            <Text muted>{t.transactions.none}</Text>
          ) : (
            <TransactionsTable
              expenses={rows}
              lines={data.lines}
              accounts={data.accounts}
              categories={data.categories}
              productCategories={data.productCategories}
              sort={sort}
              onSort={sortBy}
              renderCategory={renderCategory}
              footer={category ? t.transactions.countIn(rows.length, categoryName(data.categories, category)) : t.transactions.count(rows.length)}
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
          accounts={data.accounts}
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
