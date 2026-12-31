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
import { categoryColor, categoryName } from '../common/colors';
import { dayLabel, eur, monthLabel } from '../common/format';
import { PeriodPicker } from '../common/PeriodPicker';
import { useAsync } from '../common/useAsync';
import { usePeriod } from '../common/usePeriod';
import { useServices } from '../ServicesContext';

/** Scanned tickets in the period; open one to fix the category of its lines. */
export const ReceiptsPage = () => {
  const { receipts, scanning } = useServices();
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
      setActionError((e as Error).message);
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
      .filter((t) => !category || t.lines.some((l) => l.productCategoryId === category))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [data, p, category]);
  /** Newest month first, like the tickets themselves. */
  const months = useMemo(() => {
    const byMonth = new Map<string, typeof tickets>();
    for (const t of tickets) byMonth.set(t.date.slice(0, 7), [...(byMonth.get(t.date.slice(0, 7)) ?? []), t]);
    return [...byMonth.entries()];
  }, [tickets]);

  return (
    <div className="page">
      <div className="page-head">
        <PageTitle>Receipts</PageTitle>
        <div className="row">
          <PeriodPicker value={p} onChange={setP} />
          <Button asChild>
            <Link to="/shopping/scan"><Icon name="add" /> {scanning === 'ready' ? 'Scan a ticket' : 'Add a ticket'}</Link>
          </Button>
        </div>
      </div>
      {category && data && (
        <div className="row">
          <Chip>
            Showing tickets with {categoryName(data.categories, category)} · <Link to={`?from=${p.from}&to=${p.to}`}>clear</Link>
          </Chip>
        </div>
      )}
      <PendingScans />
      {state.status === 'error' && <Banner tone="error">{state.error.message}</Banner>}
      {actionError && <Banner tone="error">{actionError}</Banner>}
      {!data && <Card><Text muted>Loading…</Text></Card>}
      {data && tickets.length === 0 && <Card><Text muted>No tickets in this period.</Text></Card>}
      {data &&
        months.map(([month, list]) => (
          <Card
            key={month}
            title={monthLabel(month, 'long')}
            actions={
              <Text muted small>
                {list.length} ticket{list.length === 1 ? '' : 's'} · {eur(list.reduce((s, t) => s + sum(t.lines), 0))}
              </Text>
            }
          >
            <DisclosureList
              open={open}
              onToggle={setOpen}
              items={list.map((t) => {
                const expense = data.expenses.get(t.expenseId);
                const linked = !!expense && isBankExpense(expense);
                const main = mainCategory(t.lines);
                return {
                  key: t.expenseId,
                  icon: categoryIcon(main),
                  color: categoryColor(data.categories, main),
                  title: t.merchant,
                  meta: (
                    <>
                      <span>{dayLabel(t.date)}</span>
                      <span>{t.lines.length} item{t.lines.length === 1 ? '' : 's'}</span>
                      {linked && <Tag tone="ok">Linked to bank</Tag>}
                    </>
                  ),
                  value: eur(sum(t.lines)),
                  details: (
                    <>
                      <div className="receipt-lines">
                        <Table>
                          <TBody>
                            {t.lines.map((l) => (
                              <Tr key={l.id} tone={category && l.productCategoryId === category ? 'highlight' : undefined}>
                                <Td><div className="desc-cell">{l.quantity ? `${l.quantity}× ` : ''}{l.description}</div></Td>
                                <Td>
                                  <Swatch color={categoryColor(data.categories, l.productCategoryId)}>
                                    <Select
                                      size="sm"
                                      aria-label={`Category of ${l.description}`}
                                      value={l.productCategoryId}
                                      options={data.categories.map((c) => ({ value: c.id, label: c.name }))}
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
                        onUnlink={() => act(() => receipts.unlink(t.expenseId))}
                        search={(m) => receipts.linkCandidates(t.expenseId, m)}
                        onLink={(bookingId) => act(() => receipts.link(t.expenseId, bookingId))}
                      />
                      <TicketActions
                        key={t.date}
                        date={t.date}
                        linked={linked}
                        onDate={(d) => act(() => receipts.setTicketDate(t.expenseId, d))}
                        onDelete={() => {
                          if (confirm(`Delete this ${t.merchant} ticket from ${t.date} and its ${t.lines.length} lines?`))
                            void act(() => receipts.deleteTicket(t.expenseId));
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
  const [scans, setScans] = useState<PendingScan[]>([]);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [error, setError] = useState<string | null>(null);

  const reload = () =>
    receipts.pendingScans().then(setScans, (e: Error) => setError(e.message));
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
    if (!confirm(`Delete all ${scans.length} waiting photos from this device?`)) return;
    await receipts.clearPendingScans();
    await reload();
  };

  return (
    <Card title={`${scans.length} ticket${scans.length === 1 ? '' : 's'} waiting to be read`}>
      {error && <Banner tone="error">{error}</Banner>}
      <Text as="p" muted small>
        Kept on this device only, deleted after {PENDING_SCAN_MAX_AGE_DAYS} days.{' '}
        {online ? 'You are online: open one to read it now.' : 'You are offline: read them once you are back online.'}
      </Text>
      <Table>
        <TBody>
          {scans.map((s) => (
            <Tr key={s.id}>
              <Td>
                {new Date(s.createdAt).toLocaleString()}
                {s.reason && <Text as="div" muted small>{s.reason}</Text>}
              </Td>
              <Td numeric muted>{Math.round(s.sizeBytes / 1024)} KB</Td>
              <Td numeric>
                <span className="row">
                  <Button asChild size="sm" variant="outlined">
                    <Link to={`/shopping/scan?pending=${encodeURIComponent(s.id)}`}>Read</Link>
                  </Button>
                  <Button size="sm" variant="text" onClick={() => void remove(s.id)}>Delete</Button>
                </span>
              </Td>
            </Tr>
          ))}
        </TBody>
      </Table>
      <div className="row">
        <Button variant="text" size="sm" onClick={() => void removeAll()}>Delete all</Button>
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
      (e: Error) => !cancelled && setError(e.message),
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
          Linked to bank booking: {expense.date} · {expense.description}
        </Text>
        <Button size="sm" variant="text" onClick={onUnlink}>Unlink</Button>
      </div>
    );
  return (
    <>
      <div className="row">
        <Text muted small>Not linked to a bank booking yet; it is matched on the next bank pull.</Text>
        {!month && (
          <Button size="sm" variant="text" onClick={() => setMonth(new Date().toISOString().slice(0, 7))}>Link…</Button>
        )}
      </div>
      {month && (
        <div>
          <div className="row">
            <TextField label="Bank bookings in" type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
            <Button size="sm" variant="text" onClick={() => (setMonth(null), setFound(null))}>Cancel</Button>
          </div>
          {error && <Banner tone="error">{error}</Banner>}
          {!found && !error && <Text muted small>Searching…</Text>}
          {found && found.length === 0 && (
            <Text muted small>
              No unlinked card payments in this month. Try another month, or pull from the bank if it isn't imported yet.
            </Text>
          )}
          {found && found.length > 0 && (
            <>
              <Text as="p" muted small>
                Ticket total {eur(expense.amount.cents)}. Same amount first, then the closest.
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
                            {sameAmount ? 'Same amount as the ticket' : `${eur(Math.abs(differenceCents))} ${differenceCents < 0 ? 'more' : 'less'} than the ticket`}
                          </Text>
                        </Td>
                        <Td numeric>
                          <Button size="sm" variant={sameAmount ? 'filled' : 'outlined'} onClick={() => onLink(b.id)}>Link</Button>
                        </Td>
                      </Tr>
                    ))}
                  </TBody>
                </Table>
              </div>
              {!showAll && found.length > CLOSEST && (
                <Button size="sm" variant="text" onClick={() => setShowAll(true)}>
                  Show all {found.length} payments this month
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
  const [value, setValue] = useState(date);
  const [editing, setEditing] = useState(false);
  if (editing)
    return (
      <div className="row bottom">
        <TextField label="Date of purchase" type="date" value={value} onChange={(e) => setValue(e.target.value)} />
        <Button disabled={!value || value === date} onClick={() => onDate(value)}>Save date</Button>
        <Button variant="text" onClick={() => (setEditing(false), setValue(date))}>Cancel</Button>
      </div>
    );
  return (
    <div className="row">
      <Button size="sm" variant="outlined" onClick={() => setEditing(true)}><Icon name="edit" /> Change date</Button>
      <Button size="sm" variant="outlined" onClick={onDelete}>
        <Icon name="delete" /> {linked ? 'Delete ticket (keeps the bank booking)' : 'Delete ticket'}
      </Button>
    </div>
  );
};
