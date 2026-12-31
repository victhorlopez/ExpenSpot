import type { Money } from './money';

/** One line of a ticket, as parsed and then reviewed by the user. */
export interface ReceiptLine {
  readonly description: string;
  /** Positive for a purchase, negative for discounts and deposit returns. */
  readonly amount: Money;
  readonly quantity?: number;
  readonly productCategoryId?: string;
  /** The text exactly as OCR read it; used to learn from the user's corrections. */
  readonly ocrText?: string;
}

/** Result of parsing a supermarket ticket, before the user confirms it. */
export interface ParsedReceipt {
  readonly merchant?: string;
  readonly date?: string;
  readonly total?: Money;
  readonly lines: readonly ReceiptLine[];
  readonly rawText: string;
}

/**
 * A saved ticket line. Stored as its own flat record (not nested in the expense)
 * so it maps 1:1 to a spreadsheet row.
 */
export interface ReceiptLineRecord {
  readonly id: string;
  readonly expenseId: string;
  /** ISO date of the ticket, denormalised so lines can be filtered by period alone. */
  readonly date: string;
  readonly merchant: string;
  readonly lineNo: number;
  readonly description: string;
  readonly amountCents: number;
  readonly currency: string;
  readonly quantity?: number;
  readonly productCategoryId: string;
  readonly ocrText?: string;
}

/** "When this store prints this text, it means this product in this category." */
export interface ReceiptCorrection {
  /** `${merchantKey}|${ocrKey}`, see correctionId(). */
  readonly id: string;
  readonly merchant: string;
  readonly ocrText: string;
  readonly description: string;
  readonly productCategoryId: string;
}

const normalise = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

export const correctionId = (merchant: string, ocrText: string): string =>
  `${normalise(merchant)}|${normalise(ocrText)}`;

/** Sum of the lines; compared against the printed total to flag OCR mistakes. */
export const linesTotalCents = (lines: readonly ReceiptLine[]): number =>
  lines.reduce((s, l) => s + l.amount.cents, 0);

/**
 * A discount line (Preisvorteil, Rabatt, Coupon) is printed under the product it
 * reduces: give it that product's category so the category's total is what was
 * really paid. Deposit lines (Pfand / Leergut) keep their own category.
 */
export const discountsFollowTheirProduct = (
  lines: readonly ReceiptLine[],
  depositCategoryId: string,
): ReceiptLine[] => {
  let product: ReceiptLine | undefined;
  return lines.map((l) => {
    if (l.productCategoryId === depositCategoryId) return l;
    if (l.amount.cents > 0) {
      product = l;
      return l;
    }
    return product?.productCategoryId ? { ...l, productCategoryId: product.productCategoryId } : l;
  });
};

/** Store name of a ticket saved without one. Saved in English; the UI translates it. */
export const UNKNOWN_STORE = 'Unknown store';

const RECEIPT_PREFIX = 'Receipt ';

/** Description of the expense a ticket creates. Saved in English; the UI translates it. */
export const receiptDescription = (merchant: string): string => RECEIPT_PREFIX + merchant;

/** The store in a description made by receiptDescription; undefined for any other text. */
export const receiptStore = (description: string): string | undefined =>
  description.startsWith(RECEIPT_PREFIX) ? description.slice(RECEIPT_PREFIX.length) : undefined;
