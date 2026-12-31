import { Banner, Button, Card, Icon, IconButton, PageTitle, RawText, Select, Table, TBody, Td, Text, TextField, TFoot, Th, THead, Tr } from '@kit';
import { type ChangeEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ReceiptParserUnavailableError } from '../../../../application/ports/out';
import type { Category } from '../../../../domain/category';
import { isValidIsoDate, type Expense } from '../../../../domain/expense';
import { money, parseAmountToCents } from '../../../../domain/money';
import { OTHER_PRODUCT_ID } from '../../../../domain/productCategory';
import { linesTotalCents, type ParsedReceipt } from '../../../../domain/receipt';
import { eur } from '../common/format';
import { useServices } from '../ServicesContext';

interface DraftLine {
  key: number;
  description: string;
  amount: string;
  quantity: string;
  productCategoryId: string;
  ocrText?: string;
}

const toInput = (cents: number) => (cents / 100).toFixed(2).replace('.', ',');

/** Bank texts can be very long; keep the dropdown readable. */
const short = (s: string, max = 40) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

const CONSENT_KEY = 'expenspot:gemini-consent';
const MAX_SIDE = 1600;

/**
 * Applies the user's quarter turns and scales the photo down to MAX_SIDE, so what is
 * sent to Gemini (or kept on the device to retry) is a few hundred KB, not several MB.
 */
const prepare = async (image: Blob, turns: number): Promise<Blob> => {
  const bmp = await createImageBitmap(image);
  const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height, 1));
  if (turns % 4 === 0 && scale === 1 && image.type === 'image/jpeg') {
    bmp.close();
    return image;
  }
  const w = Math.round(bmp.width * scale);
  const h = Math.round(bmp.height * scale);
  const c = document.createElement('canvas');
  const odd = turns % 2 === 1;
  c.width = odd ? h : w;
  c.height = odd ? w : h;
  const ctx = c.getContext('2d')!;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((turns * Math.PI) / 2);
  ctx.drawImage(bmp, -w / 2, -h / 2, w, h);
  bmp.close();
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not prepare the photo'))), 'image/jpeg', 0.85));
};

/** Upload → read → review and correct → save. Nothing is saved before "Save ticket". */
export const ScanPage = () => {
  const { receipts, scanning } = useServices();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const pendingId = params.get('pending');
  const [consented, setConsented] = useState(() => localStorage.getItem(CONSENT_KEY) === 'yes');
  const [askConsent, setAskConsent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [file, setFile] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string>();
  const [turns, setTurns] = useState(0);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [parsed, setParsed] = useState<ParsedReceipt | null>(null);
  const [merchant, setMerchant] = useState('');
  const [date, setDate] = useState('');
  const [total, setTotal] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [showRaw, setShowRaw] = useState(false);
  /** Bank bookings this ticket may have been paid with, and the one chosen ('' = keep separate). */
  const [bookings, setBookings] = useState<Expense[]>([]);
  const [linkTo, setLinkTo] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => void receipts.productCategories().then(setCats), [receipts]);
  // Opened from the "waiting to be read" list: load that photo from the device.
  useEffect(() => {
    if (!pendingId) return;
    receipts.pendingImage(pendingId).then((img) => {
      if (img) setFile(img);
      else setError('That photo is no longer on this device.');
    });
  }, [pendingId, receipts]);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const read = async (agreed = consented) => {
    if (!file) return;
    if (!agreed) return setAskConsent(true);
    setAskConsent(false);
    setError(null);
    setNotice(null);
    setReading(true);
    let image: Blob = file;
    try {
      image = await prepare(file, turns);
      const r = await receipts.scan(image);
      setParsed(r);
      setMerchant(r.merchant ?? '');
      // No printed date (often cut off in the photo): ask rather than guess today,
      // or the ticket can't be matched to its bank booking.
      setDate(r.date ?? '');
      setTotal(r.total ? toInput(r.total.cents) : '');
      setLines(
        r.lines.map((l, i) => ({
          key: i,
          description: l.description,
          amount: toInput(l.amount.cents),
          quantity: l.quantity ? String(l.quantity) : '',
          productCategoryId: l.productCategoryId ?? OTHER_PRODUCT_ID,
          ocrText: l.ocrText,
        })),
      );
      if (r.lines.length === 0) setError('No product lines were recognised. Try a sharper, straight photo, or add the lines by hand.');
    } catch (e) {
      if (e instanceof ReceiptParserUnavailableError && !pendingId) {
        // Temporary problem: keep the photo on this device so it can be read later.
        try {
          await receipts.queueScan(image, e.message);
          setNotice(`${e.message} The photo is saved on this device; read it later from Receipts.`);
          setFile(null);
          setPreview(undefined);
        } catch (qe) {
          setError(`${e.message} ${(qe as Error).message}`);
        }
      } else {
        setError(`Could not read the ticket: ${(e as Error).message}`);
      }
    } finally {
      setReading(false);
    }
  };

  const pickPhoto = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (f) {
      setFile(f);
      setTurns(0);
      setParsed(null);
      setLines([]);
    }
  };

  /** Skip the photo: open the review table empty, to type the ticket in. */
  const enterByHand = () => {
    const blank: ParsedReceipt = { lines: [], rawText: '' };
    setFile(null);
    setPreview(undefined);
    setError(null);
    setNotice(null);
    setParsed(blank);
    setMerchant('');
    setDate(new Date().toISOString().slice(0, 10));
    setTotal('');
    setLines([{ key: Date.now(), description: '', amount: '', quantity: '', productCategoryId: OTHER_PRODUCT_ID }]);
  };

  const agree = () => {
    localStorage.setItem(CONSENT_KEY, 'yes');
    setConsented(true);
    void read(true);
  };

  const update = (key: number, patch: Partial<DraftLine>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const receiptLines = lines
    .map((l) => ({ l, cents: parseAmountToCents(l.amount) }))
    .filter((x) => x.l.description.trim() && x.cents !== null)
    .map(({ l, cents }) => ({
      description: l.description.trim(),
      amount: money(cents!),
      quantity: Number(l.quantity) > 0 ? Number(l.quantity) : undefined,
      productCategoryId: l.productCategoryId,
      ocrText: l.ocrText,
    }));
  const sum = linesTotalCents(receiptLines);
  const totalCents = total ? parseAmountToCents(total) : null;
  const mismatch = totalCents !== null && totalCents !== sum;
  const ticketCents = totalCents ?? sum;

  // Look for the card payment again whenever the store, date or total changes.
  useEffect(() => {
    if (!parsed || !ticketCents || !isValidIsoDate(date)) return setBookings([]);
    let cancelled = false;
    receipts
      .findBooking({ merchant: merchant.trim() || undefined, date, total: money(ticketCents), lines: [], rawText: '' })
      .then((m) => {
        if (cancelled) return;
        const found = m.kind === 'match' ? [m.item] : m.kind === 'ambiguous' ? m.items : [];
        setBookings(found);
        setLinkTo(m.kind === 'match' ? m.item.id : '');
      });
    return () => {
      cancelled = true;
    };
  }, [parsed, merchant, date, ticketCents, receipts]);

  const dateOk = isValidIsoDate(date);
  const save = async () => {
    if (!receiptLines.length || !dateOk || saving) return;
    setSaving(true);
    try {
      await receipts.confirm(file ?? undefined, {
        merchant: merchant.trim() || undefined,
        date,
        total: money(totalCents ?? sum),
        lines: receiptLines,
        rawText: parsed?.rawText ?? '',
      }, { linkTo: linkTo || undefined });
      if (pendingId) await receipts.removePendingScan(pendingId);
      navigate(`/shopping/receipts?from=${date.slice(0, 7)}`);
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  };

  const catOptions = cats.map((c) => ({ value: c.id, label: c.name }));

  return (
    <div className="page">
      <div className="page-head">
        <PageTitle>Scan a ticket</PageTitle>
        <Link to="/shopping/receipts">Back to receipts</Link>
      </div>

      {scanning !== 'ready' && (
        <Banner tone="info">
          {scanning === 'sign-in'
            ? 'Sign in with Google to read ticket photos. You can still type a ticket in by hand.'
            : 'Reading ticket photos is not set up in this version. You can still type a ticket in by hand.'}
        </Banner>
      )}
      <Card>
        <div className="row">
          {scanning === 'ready' && (
            <>
              <Button asChild variant={file ? 'outlined' : 'filled'}>
                <label>
                  {file ? 'Take another photo' : 'Take a photo'}
                  <input type="file" accept="image/*" capture="environment" hidden onChange={pickPhoto} />
                </label>
              </Button>
              <Button asChild variant="outlined">
                <label>
                  Choose from gallery
                  <input type="file" accept="image/*" hidden onChange={pickPhoto} />
                </label>
              </Button>
            </>
          )}
          <Button variant={scanning === 'ready' ? 'text' : 'filled'} onClick={enterByHand}>Enter by hand</Button>
        </div>
        {scanning === 'ready' && preview && (
          <>
            <div className="preview">
              <img src={preview} alt="Ticket photo" className={`turned-${turns}`} />
            </div>
            <div className="row">
              <Button variant="outlined" onClick={() => setTurns((t) => (t + 3) % 4)} aria-label="Rotate left"><Icon name="rotate-left" /> Rotate</Button>
              <Button variant="outlined" onClick={() => setTurns((t) => (t + 1) % 4)} aria-label="Rotate right"><Icon name="rotate-right" /> Rotate</Button>
              <Button disabled={reading} onClick={() => void read()}>
                {reading ? 'Reading…' : parsed ? 'Read again' : 'Read ticket'}
              </Button>
            </div>
            <Text as="p" muted small>
              The photo is sent to Google Gemini to read the lines. If that fails, it is kept on this device to retry.
            </Text>
          </>
        )}
      </Card>

      {askConsent && (
        <Banner tone="warning">
          <p>
            Tickets are read by Google Gemini (free tier). The photo is sent to Google, which may use it to improve its
            models. Nothing else from ExpenSpot is sent.
          </p>
          <div className="row">
            <Button onClick={agree}>Agree and read</Button>
            <Button variant="text" onClick={() => setAskConsent(false)}>Cancel</Button>
          </div>
        </Banner>
      )}
      {notice && (
        <Banner tone="info">
          {notice} <Link to="/shopping/receipts">Go to receipts</Link>
        </Banner>
      )}
      {error && <Banner tone="error">{error}</Banner>}

      {parsed && (
        <Card title="Check and correct">
          <div className="form-grid">
            <TextField label="Store" value={merchant} onChange={(e) => setMerchant(e.target.value)} placeholder="e.g. Lidl" width="full" />
            <TextField label="Date of purchase" type="date" value={date} onChange={(e) => setDate(e.target.value)} width="full" />
            <TextField label="Total on ticket" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="0,00" width="full" />
          </div>
          <div className="table-scroll">
            <Table>
              <THead>
                <Tr><Th>Qty</Th><Th>Product</Th><Th>Category</Th><Th numeric>Amount</Th><Th /></Tr>
              </THead>
              <TBody>
                {lines.map((l) => (
                  <Tr key={l.key}>
                    <Td><TextField width="narrow" inputMode="numeric" value={l.quantity} onChange={(e) => update(l.key, { quantity: e.target.value })} aria-label="Quantity" /></Td>
                    <Td>
                      <TextField width="full" value={l.description} onChange={(e) => update(l.key, { description: e.target.value })} aria-label="Product" />
                      {l.ocrText && <Text as="div" muted small title="As read from the ticket">{l.ocrText}</Text>}
                    </Td>
                    <Td>
                      <Select size="sm" aria-label="Category" value={l.productCategoryId} options={catOptions} onChange={(v) => update(l.key, { productCategoryId: v })} />
                    </Td>
                    <Td numeric><TextField width="amount" align="right" inputMode="decimal" value={l.amount} onChange={(e) => update(l.key, { amount: e.target.value })} aria-label="Amount" /></Td>
                    <Td><IconButton icon="close" label="Remove line" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} /></Td>
                  </Tr>
                ))}
              </TBody>
              <TFoot>
                <Tr>
                  <Td colSpan={3}>
                    <Button
                      variant="text"
                      size="sm"
                      onClick={() => setLines((ls) => [...ls, { key: Date.now(), description: '', amount: '', quantity: '', productCategoryId: OTHER_PRODUCT_ID }])}
                    >
                      <Icon name="add" /> Add line
                    </Button>
                  </Td>
                  <Td numeric>{eur(sum)}</Td>
                  <Td />
                </Tr>
              </TFoot>
            </Table>
          </div>
          {mismatch && (
            <Banner tone="warning">
              Lines add up to {eur(sum)} but the ticket total is {eur(totalCents!)} (difference {eur(totalCents! - sum)}). A line may be missing or misread.
            </Banner>
          )}
          {!dateOk && (
            <Banner tone="warning">
              No date could be read from the photo. Enter the day you shopped: it is used to find the bank booking.
            </Banner>
          )}
          {bookings.length > 0 && (
            <Banner tone="info">
              <p>
                {bookings.length === 1
                  ? 'This looks like a card payment the bank already booked. Link the ticket to it so the purchase counts once.'
                  : `${bookings.length} bank bookings could be this payment. Pick one to link the ticket to it, so the purchase counts once.`}
              </p>
              <Select
                aria-label="Bank booking"
                value={linkTo}
                onChange={setLinkTo}
                options={[
                  ...bookings.map((b) => ({ value: b.id, label: `Link to ${eur(b.amount.cents)} · ${b.date} · ${short(b.description)}` })),
                  { value: '', label: 'Save as a separate expense (e.g. paid cash)' },
                ]}
              />
            </Banner>
          )}
          <div className="row">
            <Button disabled={!receiptLines.length || !dateOk || saving} onClick={save}>
              {saving ? 'Saving…' : 'Save ticket'}
            </Button>
            <Button variant="text" onClick={() => setShowRaw((v) => !v)}>{showRaw ? 'Hide' : 'Show'} Gemini's answer</Button>
          </div>
          {showRaw && <RawText>{parsed.rawText || '(no text recognised)'}</RawText>}
        </Card>
      )}
    </div>
  );
};
