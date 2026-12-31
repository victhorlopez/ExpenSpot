// Reads a ticket photo with Google's Gemini API (free tier) and returns its lines.
// The API key never reaches the browser: requests go through a GeminiTransport,
// which is the Apps Script relay in production and the Vite dev proxy locally.
import { ExpenseError } from '../../domain/expenseError';
import { ReceiptParserUnavailableError, type ReceiptParser } from '../../application/ports/out';
import type { Category } from '../../domain/category';
import { money } from '../../domain/money';
import { DEPOSIT_PRODUCT_ID } from '../../domain/productCategory';
import type { ParsedReceipt, ReceiptLine } from '../../domain/receipt';

export interface GeminiResponse {
  status: number;
  body: string;
}

/** Sends one generateContent request for a model and returns the raw HTTP answer. */
export type GeminiTransport = (model: string, request: unknown) => Promise<GeminiResponse>;

/**
 * Tried in order: fast and free first, then the stronger model when the first is busy or retired.
 * The relay uses its Script Property GEMINI_MODEL instead, if that is set.
 */
export const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash'] as const;

const RETRYABLE = new Set([429, 500, 502, 503, 504]);

interface GeminiTicket {
  merchant?: string;
  date?: string;
  totalCents?: number;
  lines?: {
    description?: string;
    amountCents?: number;
    quantity?: number;
    ocrText?: string;
    categoryId?: string;
  }[];
}

const schema = (categoryIds: string[]) => ({
  type: 'OBJECT',
  properties: {
    merchant: { type: 'STRING' },
    date: { type: 'STRING', description: 'ISO yyyy-mm-dd, only if printed on the ticket' },
    totalCents: { type: 'INTEGER' },
    lines: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          description: { type: 'STRING' },
          amountCents: { type: 'INTEGER', description: 'negative for discounts' },
          quantity: { type: 'NUMBER', description: 'units or kg' },
          ocrText: { type: 'STRING', description: 'name exactly as printed' },
          ...(categoryIds.length ? { categoryId: { type: 'STRING', enum: categoryIds } } : {}),
        },
        required: ['description', 'amountCents', 'ocrText'],
      },
    },
  },
  required: ['merchant', 'totalCents', 'lines'],
});

const prompt = (categories: readonly Pick<Category, 'id' | 'name'>[]) =>
  [
    'This is a photo of a German supermarket receipt. Return every purchased line in printed order.',
    '- Weight or quantity lines ("1,332 kg x 13,29 EUR/kg", "7,99 x 2") set the quantity of the item above; they are not lines themselves.',
    '- Pfand is its own positive line. Leergut / Pfandrückgabe (returned bottles, or a bottle-machine voucher) is its own negative line.',
    '- Preisvorteil, Rabatt and Coupon are their own negative lines.',
    '- totalCents is the amount to pay ("zu zahlen", "Summe"). Ignore the VAT table, payment and footer.',
    '- description: a readable product name; ocrText: the name exactly as printed.',
    ...(categories.length
      ? [
          '- categoryId: the best product category for the line, one of:',
          ...categories.map((c) => `  ${c.id} = ${c.name}`),
          ...(categories.some((c) => c.id === DEPOSIT_PRODUCT_ID)
            ? [`  Pfand and Leergut lines always go to "${DEPOSIT_PRODUCT_ID}".`]
            : []),
          '  A discount line (Preisvorteil, Rabatt, Coupon) gets the category of the product it is printed under.',
          '  Bags go to the category that fits best, or "other".',
        ]
      : []),
    'If the image is not a receipt, return an empty lines array.',
  ].join('\n');

const toBase64 = async (blob: Blob): Promise<string> => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

export const buildGeminiRequest = (
  base64Jpeg: string,
  mimeType: string,
  categories: readonly Pick<Category, 'id' | 'name'>[],
) => ({
  contents: [{ parts: [{ inline_data: { mime_type: mimeType, data: base64Jpeg } }, { text: prompt(categories) }] }],
  generationConfig: {
    responseMimeType: 'application/json',
    responseSchema: schema(categories.map((c) => c.id)),
    temperature: 0,
  },
});

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Turns Gemini's JSON answer into a ParsedReceipt, dropping anything malformed. */
export const fromGeminiJson = (text: string): ParsedReceipt => {
  const t = JSON.parse(text) as GeminiTicket;
  const lines = (t.lines ?? [])
    .filter((l) => l.description?.trim() && Number.isInteger(l.amountCents))
    .map(
      (l): ReceiptLine => ({
        description: l.description!.trim(),
        amount: money(l.amountCents!),
        quantity: typeof l.quantity === 'number' && l.quantity > 0 ? l.quantity : undefined,
        ocrText: l.ocrText?.trim() || undefined,
        productCategoryId: l.categoryId || undefined,
      }),
    );
  const date = t.date && ISO_DATE.test(t.date) && !Number.isNaN(Date.parse(t.date)) ? t.date : undefined;
  return {
    merchant: t.merchant?.trim() || undefined,
    date,
    total: Number.isInteger(t.totalCents) && t.totalCents! > 0 ? money(t.totalCents!) : undefined,
    lines,
    rawText: JSON.stringify(t, null, 2),
  };
};

export class GeminiReceiptParser implements ReceiptParser {
  constructor(
    private readonly transport: GeminiTransport,
    private readonly shrink: (image: Blob) => Promise<Blob> = async (b) => b,
    private readonly models: readonly string[] = GEMINI_MODELS,
  ) {}

  async parse(image: Blob, categories: readonly Pick<Category, 'id' | 'name'>[]): Promise<ParsedReceipt> {
    if (typeof navigator !== 'undefined' && navigator.onLine === false)
      throw new ReceiptParserUnavailableError('offline');
    const small = await this.shrink(image);
    const request = buildGeminiRequest(await toBase64(small), small.type || 'image/jpeg', categories);

    // A temporary problem is reported over a retired model, so that the photo is kept to retry.
    let temporary: ReceiptParserUnavailableError | undefined;
    let retired: ExpenseError | undefined;
    // Each model gets two tries; only temporary failures and retired models move on.
    for (const model of this.models) {
      for (let attempt = 0; attempt < 2; attempt++) {
        let res: GeminiResponse;
        try {
          res = await this.transport(model, request);
        } catch (e) {
          // fetch() rejects with a TypeError when the network is down; anything else is real.
          if (!(e instanceof TypeError)) throw e;
          temporary = new ReceiptParserUnavailableError('geminiUnreachable');
          continue;
        }
        if (res.status === 200) return fromGeminiJson(extractText(res.body));
        const message = errorMessage(res.body) ?? `HTTP ${res.status}`;
        if (res.status === 404) {
          // Google no longer has this model: asking again will not help, but the next one may work.
          retired = new ExpenseError('geminiRefused', { reason: message });
          break;
        }
        if (!RETRYABLE.has(res.status)) throw new ExpenseError('geminiRefused', { reason: message });
        temporary =
          res.status === 429
            ? new ReceiptParserUnavailableError('geminiQuota')
            : new ReceiptParserUnavailableError('external', { reason: message });
      }
    }
    throw temporary ?? retired ?? new ReceiptParserUnavailableError('geminiSilent');
  }
}

const extractText = (body: string): string => {
  const json = JSON.parse(body) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('');
  if (!text) throw new ExpenseError('geminiNoAnswer');
  return text;
};

const errorMessage = (body: string): string | undefined => {
  try {
    return (JSON.parse(body) as { error?: { message?: string } }).error?.message;
  } catch {
    return body.slice(0, 200) || undefined;
  }
};
