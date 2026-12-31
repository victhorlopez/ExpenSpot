import { describe, expect, it } from 'vitest';
import type { Expense } from './expense';
import { money } from './money';
import { findBookingForTicket, findTicketForBooking, mentionsStore } from './receiptMatch';

const booking = (id: string, date: string, cents: number, description = 'LIDL SAGT DANKE//MUENCHEN'): Expense => ({
  id, date, description, amount: money(cents), categoryId: 'groceries', source: 'bank:comdirect', externalId: id,
});
const ticket = { date: '2026-12-29', merchant: 'Lidl', amountCents: -8973 };

describe('receipt ↔ booking matching', () => {
  it('matches the same amount booked within the window, closest date first', () => {
    const r = findBookingForTicket(ticket, [booking('late', '2027-01-04', -8973), booking('near', '2026-12-30', -8973)]);
    expect(r).toMatchObject({ kind: 'match', item: { id: 'near' } });
  });

  it('ignores other amounts and dates outside 1 day before to 7 days after', () => {
    const r = findBookingForTicket(ticket, [
      booking('amount', '2026-12-30', -8972),
      booking('before', '2026-12-27', -8973),
      booking('after', '2027-01-06', -8973),
    ]);
    expect(r.kind).toBe('none');
  });

  it('prefers a booking naming the store, and trusts a nameless one only when it is the only fit', () => {
    const other = booking('rewe', '2026-12-29', -8973, 'REWE Markt');
    expect(findBookingForTicket(ticket, [other, booking('lidl', '2026-12-31', -8973)])).toMatchObject({ item: { id: 'lidl' } });
    expect(findBookingForTicket(ticket, [other])).toMatchObject({ kind: 'match', item: { id: 'rewe' } });
    expect(findBookingForTicket(ticket, [other, booking('aldi', '2026-12-30', -8973, 'ALDI SUED')]).kind).toBe('ambiguous');
  });

  it('does not guess between equally close bookings', () => {
    const r = findBookingForTicket(ticket, [booking('a', '2026-12-30', -8973), booking('b', '2026-12-30', -8973)]);
    expect(r).toMatchObject({ kind: 'ambiguous', items: [{ id: 'a' }, { id: 'b' }] });
  });

  it('works the other way round for a new booking', () => {
    const t = { ...booking('t', '2026-12-29', -8973, 'Receipt Lidl'), merchant: 'Lidl', source: 'receipt' as const, externalId: undefined };
    expect(findTicketForBooking(booking('x', '2026-12-31', -8973), [t])).toMatchObject({ kind: 'match', item: { id: 't' } });
  });

  it('compares store names ignoring case, spaces and accents', () => {
    expect(mentionsStore('Lidl', { description: 'Lidl Dienstl. GmbH' })).toBe(true);
    expect(mentionsStore('Netto', { description: 'NETTO MARKEN-DISCOUNT' })).toBe(true);
    expect(mentionsStore('', { description: 'anything' })).toBe(false);
  });
});
