import type { Expense } from './expense';

/**
 * Pairs a scanned ticket with the card payment the bank books for it, so the
 * purchase counts once. Pure: callers pass in which expenses are eligible.
 */

/** A booking may be dated up to this many days before / after the ticket. */
export const MATCH_DAYS_BEFORE = 1;
export const MATCH_DAYS_AFTER = 7;

export interface TicketSide {
  readonly date: string;
  readonly merchant?: string;
  readonly amountCents: number;
}

export type MatchResult<T> = { kind: 'match'; item: T } | { kind: 'ambiguous'; items: T[] } | { kind: 'none' };

const DAY = 86_400_000;
/** Days from the ticket to the booking: positive when the bank books later. */
export const daysBetween = (ticketDate: string, bookingDate: string): number =>
  Math.round((Date.parse(bookingDate) - Date.parse(ticketDate)) / DAY);

const letters = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');

/** True when the store name (e.g. "Lidl") appears in the booking's text. */
export const mentionsStore = (merchant: string | undefined, booking: Pick<Expense, 'description' | 'merchant'>): boolean => {
  const name = letters(merchant ?? '');
  if (name.length < 3) return false;
  return letters(`${booking.description} ${booking.merchant ?? ''}`).includes(name);
};

/**
 * Picks the one pairing that fits. `pairs` are already restricted to one fixed
 * side (a ticket's candidate bookings, or a booking's candidate tickets).
 */
const pickBest = <T>(pairs: { item: T; ticket: TicketSide; booking: Expense }[]): MatchResult<T> => {
  const fits = pairs.filter(({ ticket, booking }) => {
    if (booking.amount.cents !== ticket.amountCents) return false;
    const d = daysBetween(ticket.date, booking.date);
    return d >= -MATCH_DAYS_BEFORE && d <= MATCH_DAYS_AFTER;
  });
  const named = fits.filter(({ ticket, booking }) => mentionsStore(ticket.merchant, booking));
  // Without the store name in the text, only an unambiguous amount is trusted.
  const pool = named.length ? named : fits.length === 1 ? fits : [];
  if (!pool.length) return fits.length > 1 ? { kind: 'ambiguous', items: fits.map((p) => p.item) } : { kind: 'none' };

  const distance = (p: (typeof pool)[number]) => Math.abs(daysBetween(p.ticket.date, p.booking.date));
  const sorted = [...pool].sort((a, b) => distance(a) - distance(b));
  if (sorted.length > 1 && distance(sorted[0]) === distance(sorted[1]))
    return { kind: 'ambiguous', items: sorted.filter((p) => distance(p) === distance(sorted[0])).map((p) => p.item) };
  return { kind: 'match', item: sorted[0].item };
};

/** When saving a ticket: which existing bank booking it belongs to. */
export const findBookingForTicket = (ticket: TicketSide, bookings: readonly Expense[]): MatchResult<Expense> =>
  pickBest(bookings.map((b) => ({ item: b, ticket, booking: b })));

/** When a new booking arrives: which waiting ticket (a receipt expense) it pays for. */
export const findTicketForBooking = (booking: Expense, tickets: readonly Expense[]): MatchResult<Expense> =>
  pickBest(
    tickets.map((t) => ({
      item: t,
      ticket: { date: t.date, merchant: t.merchant, amountCents: t.amount.cents },
      booking,
    })),
  );

/** A saved ticket that no bank booking has claimed yet. */
export const isWaitingTicket = (e: Expense): boolean => e.source === 'receipt' && !e.externalId;
export const isBankExpense = (e: Expense): boolean => e.source.startsWith('bank:');
