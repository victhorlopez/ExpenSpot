import { Banner, Button, Card, Icon, IconButton, PageTitle, RawText, Select, Table, TBody, Td, Text, TextField, TFoot, Th, THead, Tr } from '@kit';
import { type ChangeEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { ReceiptParserUnavailableError } from '../../../../application/ports/out';
import { AppError } from '../../../../domain/appError';
import type { Category } from '../../../../domain/category';
import { isValidIsoDate, type Expense } from '../../../../domain/expense';
import { money, parseAmountToCents } from '../../../../domain/money';
import { OTHER_PRODUCT_ID } from '../../../../domain/productCategory';
import { linesTotalCents, type ParsedReceipt } from '../../../../domain/receipt';
import { useI18n } from '../i18n/I18nContext';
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
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new AppError('photoPrepare'))), 'image/jpeg', 0.85));
};

/** Upload → read → review and correct → save. Nothing is saved before "Save ticket". */
export const ScanPage = () => {
  const { receipts, scanning } = useServices();
  const { t, eur, errorText, categoryOptions, storedText } = useI18n();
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
  const [photoGone, setPhotoGone] = useState(false);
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
      else setPhotoGone(true);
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
      if (r.lines.length === 0) setError(t.scan.noLines);
    } catch (e) {
      if (e instanceof ReceiptParserUnavailableError && !pendingId) {
        // Temporary problem: keep the photo on this device so it can be read later.
        try {
          await receipts.queueScan(image, errorText(e));
          setNotice(`${errorText(e)} ${t.scan.photoSaved}`);
          setFile(null);
          setPreview(undefined);
        } catch (qe) {
          setError(`${errorText(e)} ${errorText(qe)}`);
        }
      } else {
        setError(t.scan.readError(errorText(e)));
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
      setError(errorText(e));
      setSaving(false);
    }
  };

  const catOptions = categoryOptions(cats);

  return (
    <div className="page">
      <div className="page-head">
        <PageTitle>{t.receipts.scan}</PageTitle>
        <Link to="/shopping/receipts">{t.scan.back}</Link>
      </div>

      {scanning !== 'ready' && (
        <Banner tone="info">
          {scanning === 'sign-in' ? t.scan.needsSignIn : t.scan.notSetUp}
        </Banner>
      )}
      <Card>
        <div className="row">
          {scanning === 'ready' && (
            <>
              <Button asChild variant={file ? 'outlined' : 'filled'}>
                <label>
                  {file ? t.scan.takeAnother : t.scan.takePhoto}
                  <input type="file" accept="image/*" capture="environment" hidden onChange={pickPhoto} />
                </label>
              </Button>
              <Button asChild variant="outlined">
                <label>
                  {t.scan.gallery}
                  <input type="file" accept="image/*" hidden onChange={pickPhoto} />
                </label>
              </Button>
            </>
          )}
          <Button variant={scanning === 'ready' ? 'text' : 'filled'} onClick={enterByHand}>{t.scan.byHand}</Button>
        </div>
        {scanning === 'ready' && preview && (
          <>
            <div className="preview">
              <img src={preview} alt={t.scan.photoAlt} className={`turned-${turns}`} />
            </div>
            <div className="row">
              <Button variant="outlined" onClick={() => setTurns((n) => (n + 3) % 4)} aria-label={t.scan.rotateLeft}><Icon name="rotate-left" /> {t.scan.rotate}</Button>
              <Button variant="outlined" onClick={() => setTurns((n) => (n + 1) % 4)} aria-label={t.scan.rotateRight}><Icon name="rotate-right" /> {t.scan.rotate}</Button>
              <Button disabled={reading} onClick={() => void read()}>
                {reading ? t.scan.reading : parsed ? t.scan.readAgain : t.scan.readTicket}
              </Button>
            </div>
            <Text as="p" muted small>
              {t.scan.privacy}
            </Text>
          </>
        )}
      </Card>

      {askConsent && (
        <Banner tone="warning">
          <p>{t.scan.consent}</p>
          <div className="row">
            <Button onClick={agree}>{t.scan.agree}</Button>
            <Button variant="text" onClick={() => setAskConsent(false)}>{t.common.cancel}</Button>
          </div>
        </Banner>
      )}
      {notice && (
        <Banner tone="info">
          {notice} <Link to="/shopping/receipts">{t.scan.goToReceipts}</Link>
        </Banner>
      )}
      {photoGone && !file && <Banner tone="error">{t.scan.photoGone}</Banner>}
      {error && <Banner tone="error">{error}</Banner>}

      {parsed && (
        <Card title={t.scan.check}>
          <div className="form-grid">
            <TextField label={t.scan.store} value={merchant} onChange={(e) => setMerchant(e.target.value)} placeholder={t.scan.storeExample} width="full" />
            <TextField label={t.receipts.purchaseDate} type="date" value={date} onChange={(e) => setDate(e.target.value)} width="full" />
            <TextField label={t.scan.ticketTotal} inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="0,00" width="full" />
          </div>
          <div className="table-scroll">
            <Table>
              <THead>
                <Tr><Th>{t.scan.qty}</Th><Th>{t.scan.product}</Th><Th>{t.common.category}</Th><Th numeric>{t.common.amount}</Th><Th /></Tr>
              </THead>
              <TBody>
                {lines.map((l) => (
                  <Tr key={l.key}>
                    <Td><TextField width="narrow" inputMode="numeric" value={l.quantity} onChange={(e) => update(l.key, { quantity: e.target.value })} aria-label={t.scan.quantity} /></Td>
                    <Td>
                      <TextField width="full" value={l.description} onChange={(e) => update(l.key, { description: e.target.value })} aria-label={t.scan.product} />
                      {l.ocrText && <Text as="div" muted small title={t.scan.asRead}>{l.ocrText}</Text>}
                    </Td>
                    <Td>
                      <Select size="sm" aria-label={t.common.category} value={l.productCategoryId} options={catOptions} onChange={(v) => update(l.key, { productCategoryId: v })} />
                    </Td>
                    <Td numeric><TextField width="amount" align="right" inputMode="decimal" value={l.amount} onChange={(e) => update(l.key, { amount: e.target.value })} aria-label={t.common.amount} /></Td>
                    <Td><IconButton icon="close" label={t.scan.removeLine} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} /></Td>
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
                      <Icon name="add" /> {t.scan.addLine}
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
              {t.scan.mismatch(eur(sum), eur(totalCents!), eur(totalCents! - sum))}
            </Banner>
          )}
          {!dateOk && (
            <Banner tone="warning">
              {t.scan.noDate}
            </Banner>
          )}
          {bookings.length > 0 && (
            <Banner tone="info">
              <p>
                {bookings.length === 1 ? t.scan.oneBooking : t.scan.manyBookings(bookings.length)}
              </p>
              <Select
                aria-label={t.scan.bankBooking}
                value={linkTo}
                onChange={setLinkTo}
                options={[
                  ...bookings.map((b) => ({ value: b.id, label: t.scan.linkTo(`${eur(b.amount.cents)} · ${b.date} · ${short(storedText(b.description))}`) })),
                  { value: '', label: t.scan.separate },
                ]}
              />
            </Banner>
          )}
          <div className="row">
            <Button disabled={!receiptLines.length || !dateOk || saving} onClick={save}>
              {saving ? t.common.saving : t.scan.saveTicket}
            </Button>
            <Button variant="text" onClick={() => setShowRaw((v) => !v)}>{showRaw ? t.scan.hideAnswer : t.scan.showAnswer}</Button>
          </div>
          {showRaw && <RawText>{parsed.rawText || t.scan.noText}</RawText>}
        </Card>
      )}
    </div>
  );
};
