import { AppError } from '../../domain/appError';
import { daysSincePull, isStale, pullWindowStart } from '../../domain/bankSync';
import { loadCategorizer } from './categorizer';
import type { Expense } from '../../domain/expense';
import { money } from '../../domain/money';
import { findTicketForBooking, isWaitingTicket } from '../../domain/receiptMatch';
import type { BankImportUseCases, BankSyncStatus, ImportResult } from '../ports/in';
import type {
  BankConnector,
  BankCredentials,
  BankSyncRepository,
  BankTransaction,
  BankTransactionRepository,
  CategoryRepository,
  CategoryRuleRepository,
  ExpenseRepository,
  IdGenerator,
  PullProgress,
  TanHandler,
} from '../ports/out';

export interface BankImportDeps {
  expenses: ExpenseRepository;
  sync: BankSyncRepository;
  raw: BankTransactionRepository;
  categories: CategoryRepository;
  rules?: CategoryRuleRepository;
  ids: IdGenerator;
  now?: () => Date;
}

export class BankImportService implements BankImportUseCases {
  private readonly registry = new Map<string, BankConnector>();
  private readonly now: () => Date;
  private pulling = false;

  constructor(
    connectors: BankConnector[],
    private readonly deps: BankImportDeps,
  ) {
    for (const c of connectors) this.registry.set(c.id, c);
    this.now = deps.now ?? (() => new Date());
  }

  connectors() {
    return [...this.registry.values()].map(({ id, displayName, supports }) => ({ id, displayName, supports }));
  }

  async import(connectorId: string, input: { kind: 'file'; file: File }): Promise<ImportResult> {
    const connector = this.connector(connectorId, 'file');
    return this.store(connector, await connector.fetchTransactions(input));
  }

  async status(connectorId: string): Promise<BankSyncStatus> {
    const connector = this.connector(connectorId);
    const state = await this.syncState(connectorId);
    const now = this.now();
    return {
      connectorId,
      displayName: connector.displayName,
      lastPulledAt: state?.lastPulledAt,
      ageDays: daysSincePull(state, now),
      stale: isStale(state, now),
    };
  }

  async pull(
    connectorId: string,
    credentials: BankCredentials,
    tan: TanHandler,
    onProgress?: (progress: PullProgress) => void,
    daysBack?: number,
  ): Promise<ImportResult> {
    const connector = this.connector(connectorId, 'api');
    // Guards against a double click or a second popup starting a parallel pull.
    if (this.pulling) throw new AppError('pullRunning');
    this.pulling = true;
    try {
      const state = await this.syncState(connectorId);
      const earliest = pullWindowStart(state, this.now(), daysBack);
      const txs = await connector.fetchTransactions({ kind: 'api', credentials, tan, earliest, onProgress });
      const result = await this.store(connector, txs);
      // Only after the sheet save succeeded: a failed pull is simply retried next time.
      const newest = txs.reduce((max, t) => (t.date > max ? t.date : max), state?.lastBookingDate ?? '');
      await this.deps.sync.save({
        id: connectorId,
        lastPulledAt: this.now().toISOString(),
        ...(newest ? { lastBookingDate: newest } : {}),
      });
      return result;
    } finally {
      this.pulling = false;
    }
  }

  private connector(id: string, kind?: 'file' | 'api'): BankConnector {
    const connector = this.registry.get(id);
    if (!connector) throw new Error(`Unknown bank connector: ${id}`);
    if (kind && !connector.supports.includes(kind))
      throw new Error(`${connector.displayName} does not support ${kind} import`);
    return connector;
  }

  private async syncState(id: string) {
    return (await this.deps.sync.list()).find((s) => s.id === id);
  }

  /** Saves the transactions not seen before; new ones are categorised by history, then rules, then keywords. */
  private async store(connector: BankConnector, txs: BankTransaction[]): Promise<ImportResult> {
    const existing = await this.deps.expenses.list();
    const source = `bank:${connector.id}` as const;
    const known = new Set(
      existing.filter((e) => e.source === source && e.externalId).map((e) => e.externalId),
    );
    // Deleted by the user: never bring these back.
    for (const t of await this.deps.raw.list())
      if (t.connectorId === connector.id && t.dismissedAt) known.add(String(t.externalId));
    const pulledAt = this.now().toISOString();
    const pick = await loadCategorizer(this.deps);

    const fresh: Expense[] = [];
    const freshTxs: BankTransaction[] = [];
    // Tickets saved before their card payment was booked; each can be claimed once.
    let waiting = existing.filter(isWaitingTicket);
    let matchedTickets = 0;
    for (const tx of txs) {
      if (known.has(tx.externalId)) continue;
      known.add(tx.externalId);
      freshTxs.push(tx);
      const booking: Expense = {
        id: this.deps.ids.next(),
        date: tx.date,
        description: tx.description,
        merchant: tx.merchant,
        amount: money(tx.amountCents, tx.currency),
        categoryId: pick(tx, [...existing, ...fresh]),
        source,
        externalId: tx.externalId,
      };
      const ticket = findTicketForBooking(booking, waiting);
      if (ticket.kind === 'match') {
        // Same purchase: turn the ticket's expense into the booking, keeping its id
        // (its lines stay attached), its store name and the category the user chose.
        const t = ticket.item;
        fresh.push({ ...t, date: booking.date, description: booking.description, source, externalId: tx.externalId });
        waiting = waiting.filter((w) => w.id !== t.id);
        matchedTickets++;
      } else {
        fresh.push(booking);
      }
    }
    await this.deps.expenses.saveMany(fresh);
    await this.deps.raw.saveMany(
      freshTxs.map((t) => ({
        id: `${connector.id}:${t.externalId}`,
        connectorId: connector.id,
        externalId: t.externalId,
        date: t.date,
        amountCents: t.amountCents,
        currency: t.currency,
        pulledAt,
        ...(t.raw ? { raw: t.raw } : {}),
      })),
    );
    return { imported: fresh.length, skippedDuplicates: txs.length - fresh.length, matchedTickets };
  }
}
