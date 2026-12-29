import { Banner, Button, Card, Chip, Select, Table, TBody, Td, TextField, Tr } from '@kit';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { PENDING_SCAN_MAX_AGE_DAYS, type PendingScan } from '../../../../domain/pendingScan';
import type { Expense } from '../../../../domain/expense';
import { contains } from '../../../../domain/period';
import { isBankExpense } from '../../../../domain/receiptMatch';
import type { LinkCandidate } from '../../../../application/ports/in';
import { categoryColor, categoryName } from '../common/colors';
import { eur } from '../common/format';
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

  return (
    <div className="page">
      <div className="page-head">
        <h1>Receipts</h1>
        <PeriodPicker value={p} onChange={setP} />
      </div>
      <div className="toolbar">
        {category && data && (
          <Chip>
            Showing tickets with {categoryName(data.categories, category)} · <Link to={`?from=${p.from}&to=${p.to}`}>clear</Link>
          </Chip>
        )}
        <Button asChild>
          <Link to="/shopping/scan">{scanning === 'ready' ? 'Scan a ticket' : 'Add a ticket'}</Link>
        </Button>
      </div>
      <PendingScans />
      {state.status === 'error' && <Banner tone="error">{state.error.message}</Banner>}
      {actionError && <Banner tone="error">{actionError}</Banner>}
      {!data && <Card><span className="muted">Loading…</span></Card>}
      {data && tickets.length === 0 && <Card><span className="muted">No tickets in this period.</span></Card>}
      {data &&
        tickets.map((t) => {
          const total = t.lines.reduce((s, l) => s + l.amountCents, 0);
          const isOpen = open === t.expenseId;
          return (
            <Card key={t.expenseId}>
              <button type="button" className="ticket-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : t.expenseId)}>
                <span>{isOpen ? '▾' : '▸'} {t.date} · <strong>{t.merchant}</strong> <span className="muted">· {t.lines.length} items</span></span>
                <span className="num">{eur(total)}</span>
              </button>
              {isOpen && (
                <TicketActions
                  key={t.date}
                  date={t.date}
                  linked={!!data.expenses.get(t.expenseId) && isBankExpense(data.expenses.get(t.expenseId)!)}
                  onDate={(d) => act(() => receipts.setTicketDate(t.expenseId, d))}
                  onDelete={() => {
                    if (confirm(`Delete this ${t.merchant} ticket from ${t.date} and its ${t.lines.length} lines?`))
                      void act(() => receipts.deleteTicket(t.expenseId));
                  }}
                />
              )}
              {isOpen && (
                <LinkStatus
                  expense={data.expenses.get(t.expenseId)}
                  onUnlink={() => act(() => receipts.unlink(t.expenseId))}
                  search={(month) => receipts.linkCandidates(t.expenseId, month)}
                  onLink={(bookingId) => act(() => receipts.link(t.expenseId, bookingId))}
                />
              )}
              {isOpen && (
                <Table>
                  <TBody>
                    {t.lines.map((l) => (
                      <Tr key={l.id} tone={category && l.productCategoryId === category ? 'highlight' : undefined}>
                        <Td>{l.quantity ? `${l.quantity}× ` : ''}{l.description}</Td>
                        <Td>
                          <span className="with-swatch">
                            <span className="swatch" style={{ background: categoryColor(data.categories, l.productCategoryId) }} aria-hidden />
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
                          </span>
                        </Td>
                        <Td numeric>{eur(l.amountCents)}</Td>
                      </Tr>
                    ))}
                  </TBody>
                </Table>
              )}
            </Card>
          );
        })}
    </div>
  );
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
      <p className="muted small">
        Kept on this device only, deleted after {PENDING_SCAN_MAX_AGE_DAYS} days.{' '}
        {online ? 'You are online: open one to read it now.' : 'You are offline: read them once you are back online.'}
      </p>
      <Table>
        <TBody>
          {scans.map((s) => (
            <Tr key={s.id}>
              <Td>
                {new Date(s.createdAt).toLocaleString()}
                {s.reason && <div className="muted small">{s.reason}</div>}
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
        <span className="muted small clamp-2" title={expense.description}>
          Linked to bank booking: {expense.date} · {expense.description}
        </span>
        <Button size="sm" variant="text" onClick={onUnlink}>Unlink</Button>
      </div>
    );
  return (
    <>
      <div className="row">
        <span className="muted small">Not linked to a bank booking yet; it is matched on the next bank pull.</span>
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
          {!found && !error && <span className="muted small">Searching…</span>}
          {found && found.length === 0 && (
            <span className="muted small">
              No unlinked card payments in this month. Try another month, or pull from the bank if it isn't imported yet.
            </span>
          )}
          {found && found.length > 0 && (
            <>
              <p className="muted small">
                Ticket total {eur(expense.amount.cents)}. Same amount first, then the closest.
              </p>
              <div className="table-scroll">
                <Table>
                  <TBody>
                    {(showAll ? found : found.slice(0, CLOSEST)).map(({ booking: b, sameAmount, differenceCents }) => (
                      <Tr key={b.id} tone={sameAmount ? 'highlight' : undefined}>
                        <Td>
                          <strong className="num">{eur(b.amount.cents)}</strong> · {b.date}
                          <div className="small clamp-2" title={b.description}>{b.description}</div>
                          <div className="muted small">
                            {sameAmount ? 'Same amount as the ticket' : `${eur(Math.abs(differenceCents))} ${differenceCents < 0 ? 'more' : 'less'} than the ticket`}
                          </div>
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
  return (
    <div className="row">
      <TextField label="Date of purchase" type="date" value={value} onChange={(e) => setValue(e.target.value)} />
      <Button size="sm" variant="outlined" disabled={!value || value === date} onClick={() => onDate(value)}>
        Change date
      </Button>
      <Button size="sm" variant="text" onClick={onDelete}>
        {linked ? 'Delete ticket (keeps the bank booking)' : 'Delete ticket'}
      </Button>
    </div>
  );
};
