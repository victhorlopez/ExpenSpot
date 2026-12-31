import type { PendingApproval, PendingApprovalStore } from '../../../application/ports/out';

/** localStorage, because a phone may come back from the bank's app in another tab. */
export class LocalPendingApprovalStore implements PendingApprovalStore {
  constructor(private readonly key: string) {}

  save(pending: PendingApproval): void {
    localStorage.setItem(this.key, JSON.stringify(pending));
  }

  take(): PendingApproval | undefined {
    const saved = localStorage.getItem(this.key);
    localStorage.removeItem(this.key);
    try {
      return saved ? (JSON.parse(saved) as PendingApproval) : undefined;
    } catch {
      return undefined;
    }
  }
}
