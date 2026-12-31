import { ExpandableText, Icon, IconBadge, IconButton, LinkButton, type Option, Select, SpacerRow, Table, TBody, Td, TFoot, Th, THead, Tr } from '@kit';
import { useWindowVirtualizer } from '@tanstack/react-virtual';
import { memo, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import type { Account } from '../../../../domain/account';
import type { Category } from '../../../../domain/category';
import type { Expense } from '../../../../domain/expense';
import type { ReceiptLineRecord } from '../../../../domain/receipt';
import { categoryIcon } from '../common/categoryIcons';
import { categoryColor } from '../common/colors';
import { useI18n } from '../i18n/I18nContext';

export type SortKey = 'date' | 'amount';
export interface Sort {
  key: SortKey;
  desc: boolean;
}

/** Descriptions often name the merchant already; only show it on its own when it adds something. */
const showsMerchant = (e: Expense) =>
  !!e.merchant && !e.description.toLowerCase().includes(e.merchant.toLowerCase());

type Row =
  | { key: string; expense: Expense; line?: undefined }
  | { key: string; expense: Expense; line: ReceiptLineRecord };

type Props = {
  expenses: readonly Expense[];
  lines: readonly ReceiptLineRecord[];
  /** Named in each row when there is more than one. */
  accounts: readonly Account[];
  categories: readonly Category[];
  categoryOptions: readonly Option[];
  productCategories: readonly Category[];
  sort: Sort;
  onSort: (key: SortKey) => void;
  /** Keep these three stable between renders: rows are memoised. */
  onClassify: (expenseId: string, categoryId: string) => void;
  onCreateRule: (e: Expense) => void;
  onEdit: (e: Expense) => void;
  footer: ReactNode;
  totalCents: number;
};

/** Only the rows near the visible part of the page are in the DOM; spacer rows stand in for the others. */
export const TransactionsTable = ({
  expenses, lines, accounts, categories, categoryOptions, productCategories, sort, onSort, onClassify, onCreateRule, onEdit, footer, totalCents,
}: Props) => {
  const { t, eur } = useI18n();
  const [open, setOpen] = useState<string | null>(null);

  const linesOf = useMemo(() => {
    const map = new Map<string, ReceiptLineRecord[]>();
    for (const l of lines) {
      const of = map.get(l.expenseId);
      if (of) of.push(l);
      else map.set(l.expenseId, [l]);
    }
    return map;
  }, [lines]);

  const accountNames = useMemo(
    () => new Map(accounts.length > 1 ? accounts.map((a) => [a.id, a.name]) : []),
    [accounts],
  );

  const rows = useMemo(
    () =>
      expenses.flatMap((expense): Row[] => [
        { key: expense.id, expense },
        ...(expense.id === open
          ? (linesOf.get(expense.id) ?? []).map((line) => ({ key: `line:${line.id}`, expense, line }))
          : []),
      ]),
    [expenses, linesOf, open],
  );

  // The page itself scrolls, so the virtualizer needs to know how far down the table starts.
  const wrapper = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  useLayoutEffect(() => {
    if (wrapper.current) setTop(Math.round(wrapper.current.getBoundingClientRect().top + window.scrollY));
  });

  const virtualizer = useWindowVirtualizer({
    count: rows.length,
    estimateSize: () => 57,
    getItemKey: (i) => rows[i].key,
    overscan: 10,
    scrollMargin: top,
  });
  const visible = virtualizer.getVirtualItems();
  const before = visible.length ? visible[0].start - top : 0;
  const after = visible.length ? virtualizer.getTotalSize() - (visible[visible.length - 1].end - top) : 0;

  const arrow = (key: SortKey) => sort.key === key && <> <Icon name={sort.desc ? 'down' : 'up'} /></>;

  return (
    <div className="table-scroll tx-table" ref={wrapper}>
      <Table>
        <THead>
          <Tr>
            <Th><LinkButton onClick={() => onSort('date')}>{t.common.date}{arrow('date')}</LinkButton></Th>
            <Th>{t.common.description}</Th>
            <Th>{t.common.category}</Th>
            <Th numeric><LinkButton onClick={() => onSort('amount')}>{t.common.amount}{arrow('amount')}</LinkButton></Th>
          </Tr>
        </THead>
        <TBody>
          <SpacerRow height={before} colSpan={4} />
          {visible.map(({ index, key }) => {
            const { expense, line } = rows[index];
            return line ? (
              <LineRow key={key} index={index} rowRef={virtualizer.measureElement} line={line} productCategories={productCategories} />
            ) : (
              <ExpenseRow
                key={key}
                index={index}
                rowRef={virtualizer.measureElement}
                expense={expense}
                itemCount={linesOf.get(expense.id)?.length ?? 0}
                accountName={accountNames.get(expense.accountId ?? '')}
                open={open === expense.id}
                categories={categories}
                categoryOptions={categoryOptions}
                onToggle={setOpen}
                onClassify={onClassify}
                onCreateRule={onCreateRule}
                onEdit={onEdit}
              />
            );
          })}
          <SpacerRow height={after} colSpan={4} />
        </TBody>
        <TFoot>
          <Tr>
            <Td colSpan={3}>{footer}</Td>
            <Td numeric tone={totalCents < 0 ? 'out' : 'in'}>{eur(totalCents)}</Td>
          </Tr>
        </TFoot>
      </Table>
    </div>
  );
};

type Measured = { index: number; rowRef: Ref<HTMLTableRowElement> };

const ExpenseRow = memo(({
  expense: e, itemCount, accountName, open, categories, categoryOptions, onToggle, onClassify, onCreateRule, onEdit, index, rowRef,
}: Measured & {
  expense: Expense;
  itemCount: number;
  accountName?: string;
  open: boolean;
  categories: readonly Category[];
  categoryOptions: readonly Option[];
  onToggle: (id: string | null) => void;
  onClassify: Props['onClassify'];
  onCreateRule: Props['onCreateRule'];
  onEdit: Props['onEdit'];
}) => {
  const { t, eur, storedText } = useI18n();
  const description = storedText(e.description);
  return (
    <Tr index={index} rowRef={rowRef}>
      <Td muted>{e.date}</Td>
      <Td>
        <div className="tx-desc">
          <IconBadge icon={categoryIcon(e.categoryId)} color={categoryColor(categories, e.categoryId)} />
          <ExpandableText
            lead={showsMerchant(e) ? storedText(e.merchant!) : undefined}
            text={description}
            detail={accountName}
            note={itemCount > 0 ? t.common.items(itemCount) : undefined}
            open={open}
            onToggle={() => onToggle(open ? null : e.id)}
          />
        </div>
      </Td>
      <Td>
        <div className="row">
          <Select
            size="sm"
            aria-label={t.common.categoryOf(description)}
            value={e.categoryId}
            options={categoryOptions}
            onChange={(v) => onClassify(e.id, v)}
          />
          <IconButton icon="wand" label={t.transactions.createRule} onClick={() => onCreateRule(e)} />
          <IconButton icon="edit" label={t.transactions.editOrDelete} onClick={() => onEdit(e)} />
        </div>
      </Td>
      <Td numeric tone={e.amount.cents < 0 ? 'out' : 'in'}>{eur(e.amount.cents)}</Td>
    </Tr>
  );
});

const LineRow = memo(({
  line: l, productCategories, index, rowRef,
}: Measured & { line: ReceiptLineRecord; productCategories: readonly Category[] }) => {
  const { eur, categoryName } = useI18n();
  return (
    <Tr tone="sub" index={index} rowRef={rowRef}>
      <Td />
      <Td><div className="desc-cell">{l.quantity ? `${l.quantity}× ` : ''}{l.description}</div></Td>
      <Td muted>{categoryName(productCategories, l.productCategoryId)}</Td>
      <Td numeric muted>{eur(l.amountCents)}</Td>
    </Tr>
  );
});
