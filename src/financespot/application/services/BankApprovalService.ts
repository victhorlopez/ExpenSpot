import { bankName, bankRefOf, connectionOf, type Account } from '../../domain/account';
import { ExpenseError } from '../../domain/expenseError';
import { isApproved } from '../../domain/bankSync';
import type { ApprovalReturn, BankAccountChoice, BankApprovalUseCases } from '../ports/in';
import type { IdGenerator } from '../../../shared/application/ports';
import type {
  AccountRepository,
  ApprovedAccount,
  BankApprovalGateway,
  BankApprovalRepository,
  BankDirectory,
  BankInfo,
  BankTransactionRepository,
  PendingApprovalStore,
} from '../ports/out';

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const DEFAULT_DAYS = 90;

/** Connects accounts through Enable Banking: the user approves at the bank, then picks the account. */
export class BankApprovalService implements BankApprovalUseCases {
  constructor(
    private readonly d: {
      /** Left out when there is no relay to reach it through. */
      gateway?: BankApprovalGateway;
      directory: BankDirectory;
      accounts: AccountRepository;
      approvals: BankApprovalRepository;
      raw: BankTransactionRepository;
      pending: PendingApprovalStore;
      ids: IdGenerator;
      now?: () => Date;
    },
  ) {}

  readonly available = (): boolean => !!this.d.gateway;

  banks(): Promise<BankInfo[]> {
    return this.d.directory.list();
  }

  async ready(): Promise<boolean> {
    return this.d.gateway ? this.d.gateway.ready() : false;
  }

  async connect(accountId: string, page: { redirectUrl: string; language: string }, again = false) {
    const account = await this.account(accountId);
    if (!again) {
      // Another account of this bank may have been connected already.
      const approval = (await this.d.approvals.list()).find((a) => a.id === account.bankId);
      if (isApproved(approval, this.now())) {
        const accounts = await this.gateway().accounts(approval.sessionId);
        return { kind: 'choose' as const, choices: await this.choices(account, accounts) };
      }
    }
    const bank = bankRefOf(account.bankId!)!;
    const days = (await this.banks()).find((b) => b.name === bank.name && b.country === bank.country)?.maxDays ?? DEFAULT_DAYS;
    const state = this.d.ids.next();
    const url = await this.gateway().start({
      bank,
      state,
      // An hour less than allowed, so a clock that runs ahead does not ask for too much.
      validUntil: new Date(this.now().getTime() + days * DAY_MS - HOUR_MS).toISOString(),
      ...page,
    });
    this.d.pending.save({ state, accountId });
    return { kind: 'redirect' as const, url };
  }

  async finish(back: ApprovalReturn): Promise<{ accountId: string; choices?: BankAccountChoice[] }> {
    const pending = this.d.pending.take();
    // Someone else's code must never be linked to this user's account.
    if (!pending || pending.state !== back.state) throw new ExpenseError('approvalUnexpected');
    const { accountId } = pending;
    if (!back.code) throw new ExpenseError('approvalCancelled', { reason: back.error || '?' });

    const account = await this.account(accountId);
    const { sessionId, validUntil, accounts } = await this.gateway().finish(back.code);
    await this.d.approvals.save({ id: account.bankId!, sessionId, validUntil });
    if (account.bankAccount) {
      if (accounts.some((a) => a.id === account.bankAccount)) return { accountId };
      if (await this.pulled(accountId)) throw new ExpenseError('approvalOtherAccount', { name: account.name });
    }
    return { accountId, choices: await this.choices(account, accounts) };
  }

  async choose(accountId: string, bankAccount: string): Promise<void> {
    const account = await this.account(accountId);
    const taken = (await this.d.accounts.list()).find((a) => a.id !== accountId && a.bankAccount === bankAccount);
    if (taken) throw new ExpenseError('bankAccountTaken', { name: taken.name });
    if (account.bankAccount !== bankAccount && (await this.pulled(accountId))) throw new ExpenseError('accountLocked');
    await this.d.accounts.save({ ...account, bankAccount });
  }

  private async choices(account: Account, approved: readonly ApprovedAccount[]): Promise<BankAccountChoice[]> {
    if (!approved.length) throw new ExpenseError('enableBankingNoAccounts');
    const taken = new Set((await this.d.accounts.list()).filter((a) => a.id !== account.id).map((a) => a.bankAccount));
    return approved.map((a) => ({
      ...a,
      // The app adds up euros only. "XXX" stands for an account without one fixed currency.
      ...(taken.has(a.id) ? { problem: 'taken' as const } : a.currency && !['EUR', 'XXX'].includes(a.currency) ? { problem: 'currency' as const } : {}),
    }));
  }

  private async pulled(accountId: string): Promise<boolean> {
    return (await this.d.raw.list()).some((t) => t.accountId === accountId);
  }

  private async account(id: string): Promise<Account> {
    const account = (await this.d.accounts.list()).find((a) => a.id === id);
    if (!account) throw new ExpenseError('accountUnknown', { id });
    if (connectionOf(account) !== 'enablebanking' || !account.bankId || !bankRefOf(account.bankId))
      throw new Error(`${bankName(account.bankId ?? id)} is not connected through Enable Banking`);
    return account;
  }

  private gateway(): BankApprovalGateway {
    if (!this.d.gateway) throw new ExpenseError('enableBankingNotSetUp');
    return this.d.gateway;
  }

  private now(): Date {
    return this.d.now?.() ?? new Date();
  }
}
