import { Banner, Button, Card, Chip, Select, Table, TBody, Td, Tr } from '@kit';
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { PENDING_SCAN_MAX_AGE_DAYS, type PendingScan } from '../../../../domain/pendingScan';
import { contains } from '../../../../domain/period';
import { categoryColor, categoryName } from '../common/colors';
import { eur } from '../common/format';
import { PeriodPicker } from '../common/PeriodPicker';
import { useAsync } from '../common/useAsync';
import { usePeriod } from '../common/usePeriod';
import { useServices } from '../ServicesContext';

/** Scanned tickets in the period; open one to fix the category of its lines. */
export const ReceiptsPage = () => {
  const { receipts } = useServices();
  const [p, setP] = usePeriod();
  const [params] = useSearchParams();
  const category = params.get('category') ?? '';
  const [open, setOpen] = useState<string | null>(null);
  const [state, reload] = useAsync(
    async () => ({ lines: await receipts.lines(), categories: await receipts.productCategories() }),
    [receipts],
  );
  const data = state.data;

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
          <Link to="/shopping/scan">Scan a ticket</Link>
        </Button>
      </div>
      <PendingScans />
      {state.status === 'error' && <Banner tone="error">{state.error.message}</Banner>}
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
