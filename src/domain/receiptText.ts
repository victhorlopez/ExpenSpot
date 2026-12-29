import { parseAmountToCents, money } from './money';
import type { ParsedReceipt, ReceiptLine } from './receipt';

/**
 * Turns the raw OCR text of a German supermarket ticket into lines.
 * Pure string handling so it can be tested with text fixtures; the OCR
 * engine itself lives in an adapter.
 */

interface StoreProfile {
  readonly name: string;
  readonly detect: RegExp;
  /** Lines that carry the amount paid. */
  readonly totalLine: RegExp;
}

const STORES: readonly StoreProfile[] = [
  { name: 'Lidl', detect: /\bl[i1l]dl\b/i, totalLine: /^(zu\s*zahlen|summe|gesamt)\b/i },
  { name: 'REWE', detect: /\brewe\b/i, totalLine: /^(summe|zu\s*zahlen|gesamt)\b/i },
  { name: 'EDEKA', detect: /\bedeka\b|\bmarktkauf\b/i, totalLine: /^(summe|zu\s*zahlen|gesamtbetrag|gesamt)\b/i },
  { name: 'ALDI', detect: /\baldi\b/i, totalLine: /^(summe|zu\s*zahlen|gesamt)\b/i },
  { name: 'Netto', detect: /\bnetto\s*marken/i, totalLine: /^(summe|zu\s*zahlen|gesamt)\b/i },
  { name: 'Penny', detect: /\bpenny\b/i, totalLine: /^(summe|zu\s*zahlen|gesamt)\b/i },
  { name: 'Kaufland', detect: /\bkaufland\b/i, totalLine: /^(summe|zu\s*zahlen|gesamt)\b/i },
];

const GENERIC: StoreProfile = {
  name: '',
  detect: /$^/,
  totalLine: /^(summe|zu\s*zahlen|gesamt|total|betrag)\b/i,
};

/** Lines that have a price but are not products (payment, tax, change...). */
const NOT_A_PRODUCT =
  /\b(mwst|ust|steuer|netto|brutto|zwischensumme|bar\b|gegeben|r[üu]ckgeld|kartenzahlung|girocard|ec[- ]?karte|visa|mastercard|maestro|kreditkarte|bezahlung|betrag\s+eur|trinkgeld|summe|zu\s*zahlen|gesamt|datum|uhrzeit|bon\b|kasse|beleg|tse|steuer-?nr|ust-?id)\b/i;

const DISCOUNT = /\b(rabatt|preisvorteil|coupon|nachlass|aktion|sofortrabatt|ersparnis)\b/i;

// A price at the end of a line, optional minus, optional "EUR"/"€", optional VAT class letter/digit and "*".
const PRICE_AT_END = /(-?)\s*(\d{1,4}[,.]\s?\d{2})\s*(-?)\s*(?:€|eur)?\s*(?:[AB12]\s*\*?|\*)?\s*$/i;
// "2 x 1,29", "2 Stk x 0,99", "3 X 0.49"
const QTY_LINE = /^\s*(\d{1,3})\s*(?:stk\.?|st\.?)?\s*[x×*]\s*(\d{1,4}[,.]\d{2})/i;
// "0,654 kg x 1,49 EUR/kg" — information about the line above, never an item itself.
const WEIGHT_LINE = /^\s*\d+[,.]\d{1,3}\s*kg\s*[x×*]/i;
const DATE = /\b(\d{2})\.(\d{2})\.(\d{2}|\d{4})\b/;

/** Fixes typical OCR digit confusions inside number-looking tokens. */
const fixDigits = (line: string): string =>
  line.replace(/[\dOoIl|]+[,.]\s?[\dOoIl|]{2}\b/g, (tok) =>
    tok.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/\s/g, ''),
  );

const cleanDescription = (s: string): string =>
  s.replace(/\s{2,}/g, ' ').replace(/^[^\p{L}\d]+|[^\p{L}\d%.)]+$/gu, '').trim();

export const detectStore = (text: string): string | undefined =>
  STORES.find((s) => s.detect.test(text))?.name;

export const parseReceiptText = (rawText: string): ParsedReceipt => {
  const store = STORES.find((s) => s.detect.test(rawText)) ?? GENERIC;
  const rows = rawText.split(/\r?\n/).map((l) => fixDigits(l.trim())).filter(Boolean);

  let date: string | undefined;
  let totalCents: number | undefined;
  const lines: { description: string; cents: number; quantity?: number; ocrText: string }[] = [];
  let pendingQty: number | undefined;

  for (const row of rows) {
    if (!date) {
      const d = DATE.exec(row);
      if (d) {
        const year = d[3].length === 2 ? `20${d[3]}` : d[3];
        const iso = `${year}-${d[2]}-${d[1]}`;
        if (!Number.isNaN(Date.parse(iso))) date = iso;
      }
    }
    if (totalCents !== undefined) continue; // everything after the total is payment/tax info

    if (store.totalLine.test(row) && !/zwischensumme/i.test(row)) {
      const m = PRICE_AT_END.exec(row);
      const c = m && parseAmountToCents(m[2]);
      if (c) totalCents = c;
      continue;
    }

    if (WEIGHT_LINE.test(row)) continue;

    const qty = QTY_LINE.exec(row);
    if (qty) {
      const n = Number(qty[1]);
      const rest = row.slice(qty[0].length);
      const hasOwnTotal = PRICE_AT_END.test(rest) && /[\p{L}]{3,}/u.test(rest);
      // Quantity printed under the item (REWE/EDEKA) applies to the previous line;
      // printed above it (some Lidl/ALDI layouts) to the next one.
      if (!hasOwnTotal) {
        const prev = lines.at(-1);
        if (prev && prev.quantity === undefined) prev.quantity = n;
        else pendingQty = n;
        continue;
      }
    }

    const m = PRICE_AT_END.exec(row);
    if (!m) continue;
    const description = cleanDescription(row.slice(0, m.index));
    if (description.length < 2 || !/\p{L}{2,}/u.test(description)) continue;
    if (NOT_A_PRODUCT.test(description)) continue;

    let cents = parseAmountToCents(m[2]);
    if (cents === null) continue;
    const negative = m[1] === '-' || m[3] === '-' || DISCOUNT.test(description) || /leergut/i.test(description);
    if (negative) cents = -Math.abs(cents);

    lines.push({ description, cents, quantity: pendingQty, ocrText: row });
    pendingQty = undefined;
  }

  return {
    merchant: store.name || undefined,
    date,
    total: totalCents !== undefined ? money(totalCents) : undefined,
    lines: lines.map(
      (l): ReceiptLine => ({
        description: l.description,
        amount: money(l.cents),
        quantity: l.quantity,
        ocrText: l.ocrText,
      }),
    ),
    rawText,
  };
};
