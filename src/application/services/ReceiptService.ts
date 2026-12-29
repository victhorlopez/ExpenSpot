import { loadCategorizer } from './categorizer';
import { classify } from '../../domain/classifier';
import type { Expense } from '../../domain/expense';
import { money } from '../../domain/money';
import { OTHER_PRODUCT_ID } from '../../domain/productCategory';
import {
  correctionId,
  linesTotalCents,
  type ParsedReceipt,
  type ReceiptCorrection,
  type ReceiptLine,
  type ReceiptLineRecord,
} from '../../domain/receipt';
import type { ReceiptUseCases } from '../ports/in';
import type {
  CategoryRepository,
  CategoryRuleRepository,
  ExpenseRepository,
  IdGenerator,
  ReceiptCorrectionRepository,
  ReceiptImageStore,
  ReceiptLineRepository,
  ReceiptParser,
} from '../ports/out';

export interface ReceiptServiceDeps {
  parser: ReceiptParser;
  images: ReceiptImageStore;
  expenses: ExpenseRepository;
  lines: ReceiptLineRepository;
  corrections: ReceiptCorrectionRepository;
  categories: CategoryRepository;
  rules?: CategoryRuleRepository;
  productCategories: CategoryRepository;
  ids: IdGenerator;
  today?: () => string;
}

export class ReceiptService implements ReceiptUseCases {
  private readonly today: () => string;

  constructor(private readonly d: ReceiptServiceDeps) {
    this.today = d.today ?? (() => new Date().toISOString().slice(0, 10));
  }

  productCategories() {
    return this.d.productCategories.list();
  }

  async scan(image: Blob, onProgress?: (fraction: number) => void): Promise<ParsedReceipt> {
    const [parsed, corrections, productCats] = await Promise.all([
      this.d.parser.parse(image, onProgress),
      this.d.corrections.list(),
      this.d.productCategories.list(),
    ]);
    const known = new Map(corrections.map((c) => [c.id, c]));
    const merchant = parsed.merchant ?? '';
    return {
      ...parsed,
      lines: parsed.lines.map((l): ReceiptLine => {
        const fix = l.ocrText ? known.get(correctionId(merchant, l.ocrText)) : undefined;
        if (fix) return { ...l, description: fix.description, productCategoryId: fix.productCategoryId };
        return { ...l, productCategoryId: l.productCategoryId ?? this.productCategoryFor(l.description, productCats) };
      }),
    };
  }

  async confirm(image: Blob, receipt: ParsedReceipt, categoryId?: string): Promise<Expense> {
    const totalCents = receipt.total?.cents ?? linesTotalCents(receipt.lines);
    const date = receipt.date ?? this.today();
    const imageId = await this.d.images.store(image, `receipt-${date}-${Date.now()}.jpg`);
    const merchant = receipt.merchant?.trim() || 'Unknown store';
    const productCats = await this.d.productCategories.list();
    const pick = categoryId ? undefined : await loadCategorizer(this.d);
    const history = pick ? await this.d.expenses.list() : [];
    const expense: Expense = {
      id: this.d.ids.next(),
      date,
      description: `Receipt ${merchant}`,
      merchant,
      amount: money(-Math.abs(totalCents)),
      categoryId: categoryId ?? pick!({ description: merchant, merchant }, history),
      source: 'receipt',
      receiptImageId: imageId,
    };
    const records: ReceiptLineRecord[] = receipt.lines.map((l, i) => ({
      id: this.d.ids.next(),
      expenseId: expense.id,
      date,
      merchant,
      lineNo: i + 1,
      description: l.description,
      amountCents: l.amount.cents,
      currency: l.amount.currency,
      quantity: l.quantity,
      productCategoryId: l.productCategoryId ?? this.productCategoryFor(l.description, productCats),
      ocrText: l.ocrText,
    }));
    await this.d.expenses.save(expense);
    await this.d.lines.saveMany(records);
    await this.learn(records.filter((r) => r.ocrText));
    return expense;
  }

  async lines(expenseId?: string): Promise<ReceiptLineRecord[]> {
    const all = await this.d.lines.list();
    return (expenseId ? all.filter((l) => l.expenseId === expenseId) : all).sort(
      (a, b) => b.date.localeCompare(a.date) || a.expenseId.localeCompare(b.expenseId) || a.lineNo - b.lineNo,
    );
  }

  async recategorizeLine(lineId: string, productCategoryId: string): Promise<ReceiptLineRecord> {
    const [all, cats] = await Promise.all([this.d.lines.list(), this.d.productCategories.list()]);
    const found = all.find((l) => l.id === lineId);
    if (!found) throw new Error(`Receipt line not found: ${lineId}`);
    if (!cats.some((c) => c.id === productCategoryId)) throw new Error(`Unknown product category: ${productCategoryId}`);
    const updated = { ...found, productCategoryId };
    await this.d.lines.save(updated);
    await this.learn([updated]);
    return updated;
  }

  /** Remembers how each OCR text was named/categorised, to apply on the next scan. */
  private async learn(records: ReceiptLineRecord[]): Promise<void> {
    const learned = records
      .filter((r) => r.ocrText)
      .map(
        (r): ReceiptCorrection => ({
          id: correctionId(r.merchant, r.ocrText!),
          merchant: r.merchant,
          ocrText: r.ocrText!,
          description: r.description,
          productCategoryId: r.productCategoryId,
        }),
      );
    if (learned.length) await this.d.corrections.saveMany(learned);
  }

  private productCategoryFor(text: string, cats: Parameters<typeof classify>[1]): string {
    const id = classify(text, cats);
    return cats.some((c) => c.id === id) ? id : OTHER_PRODUCT_ID;
  }
}
