import { Banner, Button, Card, IconButton, Select, Table, TBody, Td, TextField, TFoot, Th, THead, Tr } from '@kit';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { Category } from '../../../../domain/category';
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

/** Rotates a photo by quarter turns on a canvas so the user can fix sideways pictures before OCR. */
const rotate = async (image: Blob, turns: number): Promise<Blob> => {
  if (turns % 4 === 0) return image;
  const bmp = await createImageBitmap(image);
  const c = document.createElement('canvas');
  const odd = turns % 2 === 1;
  c.width = odd ? bmp.height : bmp.width;
  c.height = odd ? bmp.width : bmp.height;
  const ctx = c.getContext('2d')!;
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((turns * Math.PI) / 2);
  ctx.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
  bmp.close();
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not rotate'))), 'image/jpeg', 0.92));
};

/** Upload → read → review and correct → save. Nothing is saved before "Save ticket". */
export const ScanPage = () => {
  const { receipts } = useServices();
  const navigate = useNavigate();
  const [file, setFile] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string>();
  const [turns, setTurns] = useState(0);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [parsed, setParsed] = useState<ParsedReceipt | null>(null);
  const [merchant, setMerchant] = useState('');
  const [date, setDate] = useState('');
  const [total, setTotal] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [showRaw, setShowRaw] = useState(false);

  useEffect(() => void receipts.productCategories().then(setCats), [receipts]);
  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const read = async () => {
    if (!file) return;
    setError(null);
    setProgress(0);
    try {
      const image = await rotate(file, turns);
      const r = await receipts.scan(image, setProgress);
      setParsed(r);
      setMerchant(r.merchant ?? '');
      setDate(r.date ?? new Date().toISOString().slice(0, 10));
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
      setError(`Could not read the ticket: ${(e as Error).message}`);
    } finally {
      setProgress(null);
    }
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

  const save = async () => {
    if (!file || !receiptLines.length) return;
    try {
      await receipts.confirm(file, {
        merchant: merchant.trim() || undefined,
        date,
        total: money(totalCents ?? sum),
        lines: receiptLines,
        rawText: parsed?.rawText ?? '',
      });
      navigate(`/shopping/receipts?from=${date.slice(0, 7)}`);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const catOptions = cats.map((c) => ({ value: c.id, label: c.name }));

  return (
    <div className="page">
      <div className="page-head">
        <h1>Scan a ticket</h1>
        <Link to="/shopping/receipts">Back to receipts</Link>
      </div>

      <Card>
        <div className="row">
          <Button asChild variant={file ? 'outlined' : 'filled'}>
            <label>
              {file ? 'Choose another photo' : 'Take or choose a photo'}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    setFile(f);
                    setTurns(0);
                    setParsed(null);
                    setLines([]);
                  }
                }}
              />
            </label>
          </Button>
        </div>
        {preview && (
          <>
            <div className="preview">
              <img src={preview} alt="Ticket photo" style={{ transform: `rotate(${turns * 90}deg)` }} />
            </div>
            <div className="row">
              <Button variant="outlined" onClick={() => setTurns((t) => (t + 3) % 4)} aria-label="Rotate left">⟲ Rotate</Button>
              <Button variant="outlined" onClick={() => setTurns((t) => (t + 1) % 4)} aria-label="Rotate right">⟳ Rotate</Button>
              <Button disabled={progress !== null} onClick={read}>
                {progress !== null ? `Reading… ${Math.round(progress * 100)}%` : parsed ? 'Read again' : 'Read ticket'}
              </Button>
            </div>
            <p className="muted small">Text is read on this device. The first scan downloads the German text model (a few MB), later scans reuse it.</p>
          </>
        )}
      </Card>

      {error && <Banner tone="error">{error}</Banner>}

      {parsed && (
        <Card title="Check and correct">
          <div className="form-grid">
            <TextField label="Store" value={merchant} onChange={(e) => setMerchant(e.target.value)} placeholder="e.g. Lidl" width="full" />
            <TextField label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} width="full" />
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
                      {l.ocrText && <div className="muted small" title="As read from the ticket">{l.ocrText}</div>}
                    </Td>
                    <Td>
                      <Select size="sm" aria-label="Category" value={l.productCategoryId} options={catOptions} onChange={(v) => update(l.key, { productCategoryId: v })} />
                    </Td>
                    <Td numeric><TextField width="amount" align="right" inputMode="decimal" value={l.amount} onChange={(e) => update(l.key, { amount: e.target.value })} aria-label="Amount" /></Td>
                    <Td><IconButton label="Remove line" onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}>✕</IconButton></Td>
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
                      + Add line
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
          <div className="row">
            <Button disabled={!receiptLines.length} onClick={save}>Save ticket</Button>
            <Button variant="text" onClick={() => setShowRaw((v) => !v)}>{showRaw ? 'Hide' : 'Show'} recognised text</Button>
          </div>
          {showRaw && <pre className="raw">{parsed.rawText || '(no text recognised)'}</pre>}
        </Card>
      )}
    </div>
  );
};
