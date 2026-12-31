import { ExpandableText, Icon, IconBadge, LinkButton, SpacerRow, Table, TBody, Td, TFoot, Th, THead, Tr } from '@kit';
import { useWindowVirtualizer } from '@tanstack/react-virtual';
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import type { Account } from '../../domain/account';
import type { Category } from '../../domain/category';
import type { Expense } from '../../domain/expense';
import type { ReceiptLineRecord } from '../../domain/receipt';
import { categoryIcon } from '../common/categoryIcons';
import { categoryColor } from '../common/colors';
import { useI18n } from '../i18n/useI18n';
import type { Sort, SortKey } from './expenseSort';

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
  productCategories: readonly Category[];
  sort: Sort;
  onSort: (key: SortKey) => void;
  /** What the category column shows. Keep it stable between renders: rows are memoised. */
  renderCategory: (e: Expense) => ReactNode;
  footer: ReactNode;
  totalCents: number;
};

/** Only the rows near the visible part of the page are in the DOM; spacer rows stand in for the others. */
export const TransactionsTable = ({
  expenses, lines, accounts, categories, productCategories, sort, onSort, renderCategory, footer, totalCents,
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
  // What is above the table can also change height without this rendering again.
  useEffect(() => {
    const observer = new ResizeObserver(() => {
      if (wrapper.current) setTop(Math.round(wrapper.current.getBoundingClientRect().top + window.scrollY));
    });
    observer.observe(document.body);
    return () => observer.disconnect();
  }, []);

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
                onToggle={setOpen}
                renderCategory={renderCategory}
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
  expense: e, itemCount, accountName, open, categories, onToggle, renderCategory, index, rowRef,
}: Measured & {
  expense: Expense;
  itemCount: number;
  accountName?: string;
  open: boolean;
  categories: readonly Category[];
  onToggle: (id: string | null) => void;
  renderCategory: Props['renderCategory'];
}) => {
  const { t, eur, storedText } = useI18n();
  return (
    <Tr index={index} rowRef={rowRef}>
      <Td muted>{e.date}</Td>
      <Td>
        <div className="tx-desc">
          <IconBadge icon={categoryIcon(e.categoryId)} color={categoryColor(categories, e.categoryId)} />
          <ExpandableText
            lead={showsMerchant(e) ? storedText(e.merchant!) : undefined}
            text={storedText(e.description)}
            detail={accountName}
            note={itemCount > 0 ? t.common.items(itemCount) : undefined}
            open={open}
            onToggle={() => onToggle(open ? null : e.id)}
          />
        </div>
      </Td>
      <Td>{renderCategory(e)}</Td>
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
