import { Banner, Button, Card, Chip, DisclosureList, Icon, PageTitle, Select, Swatch, Table, Tag, TBody, Td, Text, TextField, Tr } from '@kit';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { PENDING_SCAN_MAX_AGE_DAYS, type PendingScan } from '../../../../domain/pendingScan';
import type { Expense } from '../../../../domain/expense';
import { contains } from '../../../../domain/period';
import type { ReceiptLineRecord } from '../../../../domain/receipt';
import { isBankExpense } from '../../../../domain/receiptMatch';
import type { LinkCandidate } from '../../../../application/ports/in';
import { categoryIcon } from '../common/categoryIcons';
import { categoryColor } from '../common/colors';
import { PeriodPicker } from '../common/PeriodPicker';
import { useAsync } from '../common/useAsync';
import { usePeriod } from '../common/usePeriod';
import { useI18n } from '../i18n/I18nContext';
import { useServices } from '../ServicesContext';

/** Scanned tickets in the period; open one to fix the category of its lines. */
export const ReceiptsPage = () => {
  const { receipts, scanning } = useServices();
  const { t, eur, dayLabel, monthLabel, errorText, categoryName, categoryOptions, storedText } = useI18n();
  const [p, setP] = usePeriod();
  const [params] = useSearchParams();
  const category = params.get('category') ?? '';
  const [open, setOpen] = useState<string | null>(null);
  const [state, reload] = useAsync(
    async () => ({
      lines: await receipts.lines(),
      categories: await receipts.productCategories(),
      expenses: new Map((await receipts.ticketExpenses()).map((e) => [e.id, e])),
    }),
    [receipts],
  );
  const data = state.data;
  const [actionError, setActionError] = useState<string | null>(null);
  const act = async (fn: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await fn();
      reload();
    } catch (e) {
      setActionError(errorText(e));
    }
  };

  const tickets = useMemo(() => {
    if (!data) return [];
    const byExpense = new Map<string, typeof data.lines>();
    for (const l of data.lines) {
      if (!contains(p, l.date)) continue;
      byExpense.set(l.expenseId, [...(byExpense.get(l.expenseId) ?? []), l]);
    }
    return [...byExpense.entries()]
      .map(([expenseId, lines]) => ({ expenseId, lines, date: lines[0].date, merchant: lines[0].merchant }))
      .filter((ticket) => !category || ticket.lines.some((l) => l.productCategoryId === category))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [data, p, category]);
  /** Newest month first, like the tickets themselves. */
  const months = useMemo(() => {
    const byMonth = new Map<string, typeof tickets>();
    for (const x of tickets) byMonth.set(x.date.slice(0, 7), [...(byMonth.get(x.date.slice(0, 7)) ?? []), x]);
    return [...byMonth.entries()];
  }, [tickets]);

  return (
    <div className="page">
      <div className="page-head">
        <PageTitle>{t.nav.receipts}</PageTitle>
        <div className="row">
          <PeriodPicker value={p} onChange={setP} />
          <Button asChild>
            <Link to="/shopping/scan"><Icon name="add" /> {scanning === 'ready' ? t.receipts.scan : t.receipts.addTicket}</Link>
          </Button>
        </div>
      </div>
      {category && data && (
        <div className="row">
          <Chip>
            {t.receipts.showingWith(categoryName(data.categories, category))} · <Link to={`?from=${p.from}&to=${p.to}`}>{t.receipts.clear}</Link>
          </Chip>
        </div>
      )}
      <PendingScans />
      {state.status === 'error' && <Banner tone="error">{errorText(state.error)}</Banner>}
      {actionError && <Banner tone="error">{actionError}</Banner>}
      {!data && <Card><Text muted>{t.common.loading}</Text></Card>}
      {data && tickets.length === 0 && <Card><Text muted>{t.receipts.none}</Text></Card>}
      {data &&
        months.map(([month, list]) => (
          <Card
            key={month}
            title={monthLabel(month, 'long')}
            actions={
              <Text muted small>
                {t.receipts.tickets(list.length)} · {eur(list.reduce((s, x) => s + sum(x.lines), 0))}
              </Text>
            }
          >
            <DisclosureList
              open={open}
              onToggle={setOpen}
              items={list.map((ticket) => {
                const expense = data.expenses.get(ticket.expenseId);
                const linked = !!expense && isBankExpense(expense);
                const main = mainCategory(ticket.lines);
                return {
                  key: ticket.expenseId,
                  icon: categoryIcon(main),
                  color: categoryColor(data.categories, main),
                  title: storedText(ticket.merchant),
                  meta: (
                    <>
                      <span>{dayLabel(ticket.date)}</span>
                      <span>{t.common.items(ticket.lines.length)}</span>
                      {linked && <Tag tone="ok">{t.receipts.linked}</Tag>}
                    </>
                  ),
                  value: eur(sum(ticket.lines)),
                  details: (
                    <>
                      <div className="receipt-lines">
                        <Table>
                          <TBody>
                            {ticket.lines.map((l) => (
                              <Tr key={l.id} tone={category && l.productCategoryId === category ? 'highlight' : undefined}>
                                <Td><div className="desc-cell">{l.quantity ? `${l.quantity}× ` : ''}{l.description}</div></Td>
                                <Td>
                                  <Swatch color={categoryColor(data.categories, l.productCategoryId)}>
                                    <Select
                                      size="sm"
                                      aria-label={t.common.categoryOf(l.description)}
                                      value={l.productCategoryId}
                                      options={categoryOptions(data.categories)}
                                      onChange={async (v) => {
                                        await receipts.recategorizeLine(l.id, v);
                                        reload();
                                      }}
                                    />
                                  </Swatch>
                                </Td>
                                <Td numeric>{eur(l.amountCents)}</Td>
                              </Tr>
                            ))}
                          </TBody>
                        </Table>
                      </div>
                      <LinkStatus
                        expense={expense}
                        onUnlink={() => act(() => receipts.unlink(ticket.expenseId))}
                        search={(m) => receipts.linkCandidates(ticket.expenseId, m)}
                        onLink={(bookingId) => act(() => receipts.link(ticket.expenseId, bookingId))}
                      />
                      <TicketActions
                        key={ticket.date}
                        date={ticket.date}
                        linked={linked}
                        onDate={(d) => act(() => receipts.setTicketDate(ticket.expenseId, d))}
                        onDelete={() => {
                          if (confirm(t.receipts.confirmDelete(storedText(ticket.merchant), ticket.date, ticket.lines.length)))
                            void act(() => receipts.deleteTicket(ticket.expenseId));
                        }}
                      />
                    </>
                  ),
                };
              })}
            />
          </Card>
        ))}
    </div>
  );
};

const sum = (lines: readonly ReceiptLineRecord[]) => lines.reduce((s, l) => s + l.amountCents, 0);

/** The category most of the ticket's money went to. */
const mainCategory = (lines: readonly ReceiptLineRecord[]) => {
  const byCategory = new Map<string, number>();
  for (const l of lines) byCategory.set(l.productCategoryId, (byCategory.get(l.productCategoryId) ?? 0) + l.amountCents);
  return [...byCategory.entries()].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
};

/** Photos kept on this device because they could not be read yet. */
const PendingScans = () => {
  const { receipts } = useServices();
  const { t, errorText, dateTimeLabel } = useI18n();
  const [scans, setScans] = useState<PendingScan[]>([]);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [error, setError] = useState<string | null>(null);

  const reload = () =>
    receipts.pendingScans().then(setScans, (e: unknown) => setError(errorText(e)));
  useEffect(() => void reload(), [receipts]);
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  if (!scans.length && !error) return null;

  const remove = async (id: string) => {
    await receipts.removePendingScan(id);
    await reload();
  };
  const removeAll = async () => {
    if (!confirm(t.receipts.confirmDeletePhotos(scans.length))) return;
    await receipts.clearPendingScans();
    await reload();
  };

  return (
    <Card title={t.receipts.waiting(scans.length)}>
      {error && <Banner tone="error">{error}</Banner>}
      <Text as="p" muted small>
        {t.receipts.keptOnDevice(PENDING_SCAN_MAX_AGE_DAYS)}{' '}
        {online ? t.receipts.online : t.receipts.offline}
      </Text>
      <Table>
        <TBody>
          {scans.map((s) => (
            <Tr key={s.id}>
              <Td>
                {dateTimeLabel(s.createdAt)}
                {s.reason && <Text as="div" muted small>{s.reason}</Text>}
              </Td>
              <Td numeric muted>{Math.round(s.sizeBytes / 1024)} KB</Td>
              <Td numeric>
                <span className="row">
                  <Button asChild size="sm" variant="outlined">
                    <Link to={`/shopping/scan?pending=${encodeURIComponent(s.id)}`}>{t.receipts.read}</Link>
                  </Button>
                  <Button size="sm" variant="text" onClick={() => void remove(s.id)}>{t.common.delete}</Button>
                </span>
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
      <div className="row">
        <Button variant="text" size="sm" onClick={() => void removeAll()}>{t.receipts.deleteAll}</Button>
      </div>
    </Card>
  );
};

/** How many bookings Link… lists before "Show all". */
const CLOSEST = 5;

/** Whether a ticket is counted through its bank booking, with link / unlink actions. */
const LinkStatus = ({
  expense,
  onUnlink,
  search,
  onLink,
}: {
  expense?: Expense;
  onUnlink: () => void;
  search: (month: string) => Promise<LinkCandidate[]>;
  onLink: (bookingId: string) => void;
}) => {
  const { t, eur, errorText, storedText } = useI18n();
  /** Month searched by "Link…": starts on the current month, can be moved to any other. */
  const [month, setMonth] = useState<string | null>(null);
  const [found, setFound] = useState<LinkCandidate[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    if (!month) return;
    setShowAll(false);
    let cancelled = false;
    setFound(null);
    search(month).then(
      (r) => !cancelled && setFound(r),
      (e: unknown) => !cancelled && setError(errorText(e)),
    );
    return () => {
      cancelled = true;
    };
  }, [month]);

  if (!expense) return null;
  if (isBankExpense(expense))
    return (
      <div className="row">
        <Text muted small lines={2} title={expense.description}>
          {t.receipts.linkedTo(`${expense.date} · ${storedText(expense.description)}`)}
        </Text>
        <Button size="sm" variant="text" onClick={onUnlink}>{t.receipts.unlink}</Button>
      </div>
    );
  return (
    <>
      <div className="row">
        <Text muted small>{t.receipts.notLinked}</Text>
        {!month && (
          <Button size="sm" variant="text" onClick={() => setMonth(new Date().toISOString().slice(0, 7))}>{t.receipts.findLink}</Button>
        )}
      </div>
      {month && (
        <div>
          <div className="row">
            <TextField label={t.receipts.bookingsIn} type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
            <Button size="sm" variant="text" onClick={() => (setMonth(null), setFound(null))}>{t.common.cancel}</Button>
          </div>
          {error && <Banner tone="error">{error}</Banner>}
          {!found && !error && <Text muted small>{t.receipts.searching}</Text>}
          {found && found.length === 0 && (
            <Text muted small>
              {t.receipts.noPayments}
            </Text>
          )}
          {found && found.length > 0 && (
            <>
              <Text as="p" muted small>
                {t.receipts.ticketTotal(eur(expense.amount.cents))}
              </Text>
              <div className="table-scroll">
                <Table>
                  <TBody>
                    {(showAll ? found : found.slice(0, CLOSEST)).map(({ booking: b, sameAmount, differenceCents }) => (
                      <Tr key={b.id} tone={sameAmount ? 'highlight' : undefined}>
                        <Td>
                          <strong className="num">{eur(b.amount.cents)}</strong> · {b.date}
                          <Text as="div" small lines={2} title={b.description}>{b.description}</Text>
                          <Text as="div" muted small>
                            {sameAmount
                              ? t.receipts.sameAmount
                              : (differenceCents < 0 ? t.receipts.moreThanTicket : t.receipts.lessThanTicket)(eur(Math.abs(differenceCents)))}
                          </Text>
                        </Td>
                        <Td numeric>
                          <Button size="sm" variant={sameAmount ? 'filled' : 'outlined'} onClick={() => onLink(b.id)}>{t.receipts.link}</Button>
                        </Td>
                      </Tr>
                    ))}
                  </TBody>
                </Table>
              </div>
              {!showAll && found.length > CLOSEST && (
                <Button size="sm" variant="text" onClick={() => setShowAll(true)}>
                  {t.receipts.showAllPayments(found.length)}
                </Button>
              )}
            </>
          )}
        </div>
      )}
    </>
  );
};

/** Fix the purchase date of a saved ticket, or delete it (e.g. saved twice). */
const TicketActions = ({
  date,
  linked,
  onDate,
  onDelete,
}: {
  date: string;
  linked: boolean;
  onDate: (date: string) => void;
  onDelete: () => void;
}) => {
  const { t } = useI18n();
  const [value, setValue] = useState(date);
  const [editing, setEditing] = useState(false);
  if (editing)
    return (
      <div className="row bottom">
        <TextField label={t.receipts.purchaseDate} type="date" value={value} onChange={(e) => setValue(e.target.value)} />
        <Button disabled={!value || value === date} onClick={() => onDate(value)}>{t.receipts.saveDate}</Button>
        <Button variant="text" onClick={() => (setEditing(false), setValue(date))}>{t.common.cancel}</Button>
      </div>
    );
  return (
    <div className="row">
      <Button size="sm" variant="outlined" onClick={() => setEditing(true)}><Icon name="edit" /> {t.receipts.changeDate}</Button>
      <Button size="sm" variant="outlined" onClick={onDelete}>
        <Icon name="delete" /> {linked ? t.receipts.deleteLinkedTicket : t.receipts.deleteTicket}
      </Button>
    </div>
  );
};
