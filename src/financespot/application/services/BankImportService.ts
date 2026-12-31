import { bankName, connectionOf, type Account } from '../../domain/account';
import { ExpenseError } from '../../domain/expenseError';
import { daysSincePull, isApproved, isStale, pullWindowStart } from '../../domain/bankSync';
import { adoptUnassigned } from './adoptUnassigned';
import { loadCategorizer } from './categorizer';
import type { Expense } from '../../domain/expense';
import { money } from '../../domain/money';
import { findTicketForBooking, isWaitingTicket } from '../../domain/receiptMatch';
import type { BankImportUseCases, BankSyncStatus, ImportResult } from '../ports/in';
import type { IdGenerator } from '../../../shared/application/ports';
import type {
  AccountRepository,
  BankApprovalRepository,
  BankConnector,
  BankCredentials,
  BankSyncRepository,
  BankTransaction,
  BankTransactionRepository,
  CategoryRepository,
  CategoryRuleRepository,
  ExpenseRepository,
  PullProgress,
  TanHandler,
} from '../ports/out';

export interface BankImportDeps {
  accounts: AccountRepository;
  expenses: ExpenseRepository;
  sync: BankSyncRepository;
  raw: BankTransactionRepository;
  /** Needed only by connectors that work with an approval. */
  approvals?: BankApprovalRepository;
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

  async import(accountId: string, input: { kind: 'file'; file: File }): Promise<ImportResult> {
    const { account, connector } = await this.open(accountId, 'file');
    return this.store(account, connector, await connector.fetchTransactions(input));
  }

  async status(accountId: string): Promise<BankSyncStatus> {
    const { account, connector } = await this.open(accountId);
    const state = await this.syncState(accountId);
    const now = this.now();
    return {
      accountId,
      accountName: account.name,
      ...(connector.supports.includes('approval') ? await this.approvalStatus(account) : { method: 'login' as const }),
      lastPulledAt: state?.lastPulledAt,
      ageDays: daysSincePull(state, now),
      stale: isStale(state, now),
    };
  }

  async statuses(): Promise<BankSyncStatus[]> {
    const pullable = (await this.deps.accounts.list()).filter((a) =>
      this.registry.get(connectionOf(a) ?? '')?.supports.some((kind) => kind !== 'file'),
    );
    return Promise.all(pullable.map((a) => this.status(a.id)));
  }

  pull(
    accountId: string,
    credentials: BankCredentials,
    tan: TanHandler,
    onProgress?: (progress: PullProgress) => void,
    daysBack?: number,
  ): Promise<ImportResult> {
    return this.run(accountId, 'api', daysBack, (account, connector, earliest) =>
      connector.fetchTransactions({
        kind: 'api', accountType: account.type ?? 'giro', credentials, tan, earliest, onProgress,
      }),
    );
  }

  pullApproved(accountId: string, onProgress?: (progress: PullProgress) => void, daysBack?: number): Promise<ImportResult> {
    return this.run(accountId, 'approval', daysBack, async (account, connector, earliest) => {
      const approval = await this.approvalOf(account);
      const { bankAccount } = account;
      const expired = () => new ExpenseError('approvalNeeded', { bank: bankName(account.bankId ?? '') });
      if (!bankAccount || !isApproved(approval, this.now())) throw expired();
      try {
        return await connector.fetchTransactions({
          kind: 'approval', sessionId: approval.sessionId, bankAccount, earliest, onProgress,
        });
      } catch (e) {
        // Withdrawn at the bank, or replaced by a newer one: from now on, ask to connect again.
        if (!(e instanceof ExpenseError) || e.code !== 'approvalNeeded') throw e;
        await this.deps.approvals?.remove(approval.id);
        throw expired();
      }
    });
  }

  private async run(
    accountId: string,
    kind: 'api' | 'approval',
    daysBack: number | undefined,
    fetch: (account: Account, connector: BankConnector, earliest: string) => Promise<BankTransaction[]>,
  ): Promise<ImportResult> {
    // Guards against a double click or a second popup starting a parallel pull.
    if (this.pulling) throw new ExpenseError('pullRunning');
    this.pulling = true;
    try {
      const { account, connector } = await this.open(accountId, kind);
      await adoptUnassigned(account, this.deps);
      const state = await this.syncState(accountId);
      const earliest = pullWindowStart(state, this.now(), daysBack);
      const txs = await fetch(account, connector, earliest);
      const result = await this.store(account, connector, txs);
      // Only after the sheet save succeeded: a failed pull is simply retried next time.
      const newest = txs.reduce((max, t) => (t.date > max ? t.date : max), state?.lastBookingDate ?? '');
      await this.deps.sync.save({
        id: accountId,
        lastPulledAt: this.now().toISOString(),
        ...(newest ? { lastBookingDate: newest } : {}),
      });
      return result;
    } finally {
      this.pulling = false;
    }
  }

  /** The account and the connector it is pulled with. */
  private async open(id: string, kind?: 'file' | 'api' | 'approval'): Promise<{ account: Account; connector: BankConnector }> {
    const account = (await this.deps.accounts.list()).find((a) => a.id === id);
    if (!account) throw new ExpenseError('accountUnknown', { id });
    const connector = this.registry.get(connectionOf(account) ?? '');
    if (!connector) throw new Error(`No bank connector for account ${id}`);
    if (kind && !connector.supports.includes(kind))
      throw new Error(`${connector.displayName} does not support ${kind} import`);
    return { account, connector };
  }

  private async approvalOf(account: Account) {
    return (await this.deps.approvals?.list())?.find((a) => a.id === account.bankId);
  }

  private async approvalStatus(account: Account) {
    const approval = await this.approvalOf(account);
    const state = !account.bankAccount ? 'none' : isApproved(approval, this.now()) ? 'valid' : 'expired';
    return { method: 'approval', approval: state, approvedUntil: state === 'valid' ? approval?.validUntil : undefined } as const;
  }

  private async syncState(id: string) {
    return (await this.deps.sync.list()).find((s) => s.id === id);
  }

  /** Saves the transactions not seen before; new ones are categorised by history, then rules, then keywords. */
  private async store(account: Account, connector: BankConnector, txs: BankTransaction[]): Promise<ImportResult> {
    // Also here, for a file import and for anything an older version of the app saved since.
    await adoptUnassigned(account, this.deps);
    const accountId = account.id;
    const existing = await this.deps.expenses.list();
    const source = `bank:${connector.id}` as const;
    // Per account: both sides of a transfer between two of them may carry the same reference.
    const known = new Set(
      existing.filter((e) => e.source === source && e.accountId === accountId && e.externalId).map((e) => e.externalId),
    );
    // Deleted by the user: never bring these back.
    for (const t of await this.deps.raw.list())
      if (t.connectorId === connector.id && t.accountId === accountId && t.dismissedAt) known.add(String(t.externalId));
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
        accountId,
        externalId: tx.externalId,
      };
      const ticket = findTicketForBooking(booking, waiting);
      if (ticket.kind === 'match') {
        // Same purchase: turn the ticket's expense into the booking, keeping its id
        // (its lines stay attached), its store name and the category the user chose.
        const t = ticket.item;
        fresh.push({ ...t, date: booking.date, description: booking.description, source, accountId, externalId: tx.externalId });
        waiting = waiting.filter((w) => w.id !== t.id);
        matchedTickets++;
      } else {
        fresh.push(booking);
      }
    }
    await this.deps.expenses.saveMany(fresh);
    await this.deps.raw.saveMany(
      freshTxs.map((t) => ({
        id: `${connector.id}:${accountId}:${t.externalId}`,
        connectorId: connector.id,
        accountId,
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
