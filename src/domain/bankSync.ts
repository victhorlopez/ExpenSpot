// Rules for pulling transactions from a bank API: when data counts as stale,
// how far back a pull reaches, and how new transactions inherit a category.
import { UNCATEGORIZED_ID } from './category';
import type { Expense } from './expense';

/** Data older than this triggers the "your data is X days old" prompt. */
export const STALE_AFTER_DAYS = 7;
/** The very first pull only reaches this far back. */
export const FIRST_PULL_DAYS = 365;
/** Later pulls re-read this many days before the last booking, to catch late bookings. */
export const OVERLAP_DAYS = 3;

/** Per-account record of the last successful pull (one row in the BankSync tab). */
export interface BankSyncState {
  /** The account id. Pulls from before accounts existed used the connector id. */
  readonly id: string;
  /** ISO timestamp of the last successful pull. */
  readonly lastPulledAt?: string;
  /** Newest booking date seen so far, YYYY-MM-DD. */
  readonly lastBookingDate?: string;
}

/**
 * The user's approval for reading one bank through Enable Banking (one row in the
 * BankApprovals tab). Shared by that bank's accounts and by all devices. Useless
 * without the key kept in the relay.
 */
export interface BankApproval {
  /** The bank id. */
  readonly id: string;
  readonly sessionId: string;
  /** ISO timestamp. */
  readonly validUntil: string;
}

export const isApproved = (approval: BankApproval | undefined, now: Date): approval is BankApproval =>
  !!approval && Date.parse(approval.validUntil) > now.getTime();

const DAY_MS = 86_400_000;
const isoDate = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (iso: string, days: number) => isoDate(new Date(Date.parse(iso) + days * DAY_MS));

/** Whole days since the last pull, or null if never pulled. */
export const daysSincePull = (state: BankSyncState | undefined, now: Date): number | null =>
  state?.lastPulledAt ? Math.floor((now.getTime() - Date.parse(state.lastPulledAt)) / DAY_MS) : null;

export const isStale = (state: BankSyncState | undefined, now: Date): boolean => {
  const days = daysSincePull(state, now);
  return days === null || days >= STALE_AFTER_DAYS;
};

/** Earliest booking date (inclusive) a pull should fetch; daysBack overrides the last-booking rule. */
export const pullWindowStart = (state: BankSyncState | undefined, now: Date, daysBack?: number): string =>
  state?.lastBookingDate && daysBack === undefined
    ? addDays(state.lastBookingDate, -OVERLAP_DAYS)
    : addDays(isoDate(now), -(daysBack ?? FIRST_PULL_DAYS));

/**
 * What a transaction is "about": the counterparty if known, else the description,
 * lower-cased with digits and punctuation removed so "Rechnung 123" ≈ "Rechnung 456".
 */
export const reasonKey = (e: { merchant?: string; description: string }): string =>
  (e.merchant?.trim() || e.description)
    .toLowerCase()
    .replace(/[^\p{L}]+/gu, ' ')
    .trim();

/** The category of the newest categorised expense with the same reason; otherwise uncategorised. */
export const inheritCategory = (
  tx: { merchant?: string; description: string },
  history: readonly Expense[],
): string => {
  const key = reasonKey(tx);
  if (!key) return UNCATEGORIZED_ID;
  let best: Expense | undefined;
  for (const e of history) {
    if (e.categoryId === UNCATEGORIZED_ID || reasonKey(e) !== key) continue;
    if (!best || e.date > best.date) best = e;
  }
  return best?.categoryId ?? UNCATEGORIZED_ID;
};
