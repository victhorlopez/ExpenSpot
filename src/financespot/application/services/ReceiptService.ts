import { SharedError } from '../../../shared/domain/appError';
import { ExpenseError } from '../../domain/expenseError';
import { loadCategorizer } from './categorizer';
import { classify } from '../../domain/classifier';
import { isValidIsoDate, type Expense } from '../../domain/expense';
import { money } from '../../domain/money';
import {
  isPendingScanExpired,
  MAX_PENDING_SCANS,
  type PendingScan,
} from '../../domain/pendingScan';
import { DEPOSIT_PRODUCT_ID, OTHER_PRODUCT_ID } from '../../domain/productCategory';
import {
  daysBetween,
  findBookingForTicket,
  isBankExpense,
  mentionsStore,
  type MatchResult,
} from '../../domain/receiptMatch';
import {
  correctionId,
  discountsFollowTheirProduct,
  linesTotalCents,
  receiptDescription,
  UNKNOWN_STORE,
  type ParsedReceipt,
  type ReceiptCorrection,
  type ReceiptLine,
  type ReceiptLineRecord,
} from '../../domain/receipt';
import type { ConfirmOptions, LinkCandidate, ReceiptUseCases } from '../ports/in';
import type { IdGenerator } from '../../../shared/application/ports';
import type {
  CategoryRepository,
  CategoryRuleRepository,
  ExpenseRepository,
  PendingScanStore,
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
  pending: PendingScanStore;
  today?: () => string;
  now?: () => Date;
}

export class ReceiptService implements ReceiptUseCases {
  private readonly today: () => string;
  private readonly now: () => Date;

  constructor(private readonly d: ReceiptServiceDeps) {
    this.today = d.today ?? (() => new Date().toISOString().slice(0, 10));
    this.now = d.now ?? (() => new Date());
  }

  async queueScan(image: Blob, reason?: string): Promise<PendingScan> {
    const waiting = await this.pendingScans();
    if (waiting.length >= MAX_PENDING_SCANS)
      throw new ExpenseError('scanQueueFull', { max: MAX_PENDING_SCANS });
    const scan: PendingScan = {
      id: this.d.ids.next(),
      createdAt: this.now().toISOString(),
      sizeBytes: image.size,
      reason,
    };
    await this.d.pending.add(scan, image);
    return scan;
  }

  async pendingScans(): Promise<PendingScan[]> {
    const all = await this.d.pending.list();
    const now = this.now();
    const expired = all.filter((s) => isPendingScanExpired(s, now));
    await Promise.all(expired.map((s) => this.d.pending.remove(s.id)));
    return all
      .filter((s) => !expired.includes(s))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  pendingImage(id: string) {
    return this.d.pending.image(id);
  }

  removePendingScan(id: string) {
    return this.d.pending.remove(id);
  }

  clearPendingScans() {
    return this.d.pending.clear();
  }

  productCategories() {
    return this.d.productCategories.list();
  }

  async scan(image: Blob): Promise<ParsedReceipt> {
    const [corrections, productCats] = await Promise.all([
      this.d.corrections.list(),
      this.d.productCategories.list(),
    ]);
    const parsed = await this.d.parser.parse(
      image,
      productCats.map((c) => ({ id: c.id, name: c.name })),
    );
    const known = new Map(corrections.map((c) => [c.id, c]));
    const valid = new Set(productCats.map((c) => c.id));
    const merchant = parsed.merchant ?? '';
    const categorised = parsed.lines.map((l): ReceiptLine => {
      // The user's own corrections win, then the parser's pick, then keywords.
      const fix = l.ocrText ? known.get(correctionId(merchant, l.ocrText)) : undefined;
      if (fix) return { ...l, description: fix.description, productCategoryId: fix.productCategoryId };
      const picked = l.productCategoryId && valid.has(l.productCategoryId) ? l.productCategoryId : undefined;
      return { ...l, productCategoryId: picked ?? this.productCategoryFor(l.description, productCats) };
    });
    return { ...parsed, lines: discountsFollowTheirProduct(categorised, DEPOSIT_PRODUCT_ID) };
  }

  async findBooking(receipt: ParsedReceipt): Promise<MatchResult<Expense>> {
    const totalCents = receipt.total?.cents ?? linesTotalCents(receipt.lines);
    const ticket = { date: receipt.date ?? this.today(), merchant: receipt.merchant, amountCents: -Math.abs(totalCents) };
    return findBookingForTicket(ticket, await this.freeBookings());
  }

  async confirm(image: Blob | undefined, receipt: ParsedReceipt, options: ConfirmOptions = {}): Promise<Expense> {
    const totalCents = receipt.total?.cents ?? linesTotalCents(receipt.lines);
    const date = receipt.date ?? this.today();
    const imageId = image ? await this.d.images.store(image, `receipt-${date}-${Date.now()}.jpg`) : undefined;
    const merchant = receipt.merchant?.trim() || UNKNOWN_STORE;
    const productCats = await this.d.productCategories.list();

    let expense: Expense;
    if (options.linkTo) {
      // The bank already booked this payment: attach the lines to it, no second expense.
      const booking = (await this.freeBookings()).find((e) => e.id === options.linkTo);
      if (!booking) throw new ExpenseError('bookingUnavailable');
      expense = { ...booking, merchant: booking.merchant ?? merchant, ...(imageId ? { receiptImageId: imageId } : {}) };
    } else {
      const pick = options.categoryId ? undefined : await loadCategorizer(this.d);
      const history = pick ? await this.d.expenses.list() : [];
      expense = {
        id: this.d.ids.next(),
        date,
        description: receiptDescription(merchant),
        merchant,
        amount: money(-Math.abs(totalCents)),
        categoryId: options.categoryId ?? pick!({ description: merchant, merchant }, history),
        source: 'receipt',
        receiptImageId: imageId,
      };
    }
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

  async ticketExpenses(): Promise<Expense[]> {
    const ids = new Set((await this.d.lines.list()).map((l) => l.expenseId));
    return (await this.d.expenses.list()).filter((e) => ids.has(e.id));
  }

  async linkCandidates(ticketExpenseId: string, month: string): Promise<LinkCandidate[]> {
    const ticket = await this.expense(ticketExpenseId);
    const off = (b: Expense) => Math.abs(b.amount.cents - ticket.amount.cents);
    const store = (b: Expense) => (mentionsStore(ticket.merchant, b) ? 0 : 1);
    const days = (b: Expense) => Math.abs(daysBetween(ticket.date, b.date));
    return (await this.freeBookings())
      .filter((b) => b.date.startsWith(month) && b.amount.cents < 0)
      .sort((a, b) => off(a) - off(b) || store(a) - store(b) || days(a) - days(b))
      .map((booking) => ({ booking, sameAmount: off(booking) === 0, differenceCents: booking.amount.cents - ticket.amount.cents }));
  }

  async link(ticketExpenseId: string, bookingId: string): Promise<Expense> {
    const ticket = await this.expense(ticketExpenseId);
    if (isBankExpense(ticket)) throw new ExpenseError('ticketLinked');
    const booking = (await this.freeBookings()).find((b) => b.id === bookingId);
    if (!booking) throw new ExpenseError('bookingUnavailable');
    const lines = (await this.d.lines.list()).filter((l) => l.expenseId === ticket.id);
    const linked: Expense = {
      ...booking,
      merchant: booking.merchant ?? ticket.merchant,
      receiptImageId: ticket.receiptImageId,
    };
    await this.d.lines.saveMany(lines.map((l) => ({ ...l, expenseId: booking.id })));
    await this.d.expenses.save(linked);
    await this.d.expenses.remove(ticket.id);
    return linked;
  }

  async unlink(bookingId: string): Promise<Expense> {
    const booking = await this.expense(bookingId);
    if (!isBankExpense(booking)) throw new ExpenseError('ticketNotLinked');
    const lines = (await this.d.lines.list()).filter((l) => l.expenseId === booking.id);
    if (!lines.length) throw new ExpenseError('bookingWithoutLines');
    const merchant = lines[0].merchant;
    const ticket: Expense = {
      id: this.d.ids.next(),
      date: lines[0].date,
      description: receiptDescription(merchant),
      merchant,
      amount: booking.amount,
      categoryId: booking.categoryId,
      source: 'receipt',
      receiptImageId: booking.receiptImageId,
    };
    const { receiptImageId: _drop, ...plainBooking } = booking;
    await this.d.expenses.save(ticket);
    await this.d.lines.saveMany(lines.map((l) => ({ ...l, expenseId: ticket.id })));
    await this.d.expenses.save(plainBooking);
    return ticket;
  }

  async setTicketDate(expenseId: string, date: string): Promise<void> {
    if (!isValidIsoDate(date)) throw new SharedError('dateInvalid', { date });
    const expense = await this.expense(expenseId);
    const lines = (await this.d.lines.list()).filter((l) => l.expenseId === expenseId);
    await this.d.lines.saveMany(lines.map((l) => ({ ...l, date })));
    // A linked bank booking keeps the bank's date; only the ticket's own expense moves.
    if (!isBankExpense(expense)) await this.d.expenses.save({ ...expense, date });
  }

  async deleteTicket(expenseId: string): Promise<void> {
    const expense = await this.expense(expenseId);
    const lines = (await this.d.lines.list()).filter((l) => l.expenseId === expenseId);
    await this.d.lines.removeMany(lines.map((l) => l.id));
    if (isBankExpense(expense)) {
      const { receiptImageId: _, ...booking } = expense;
      await this.d.expenses.save(booking);
    } else {
      await this.d.expenses.remove(expense.id);
    }
  }

  /** Bank bookings that no ticket is attached to yet. */
  private async freeBookings(): Promise<Expense[]> {
    const [expenses, lines] = await Promise.all([this.d.expenses.list(), this.d.lines.list()]);
    const withLines = new Set(lines.map((l) => l.expenseId));
    return expenses.filter((e) => isBankExpense(e) && !withLines.has(e.id));
  }

  private async expense(id: string): Promise<Expense> {
    const e = (await this.d.expenses.list()).find((x) => x.id === id);
    if (!e) throw new ExpenseError('expenseNotFound', { id });
    return e;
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
    if (!found) throw new ExpenseError('receiptLineNotFound', { id: lineId });
    if (!cats.some((c) => c.id === productCategoryId)) throw new ExpenseError('productCategoryUnknown', { id: productCategoryId });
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
