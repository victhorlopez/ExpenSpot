import { describe, expect, it } from 'vitest';
import { anything, checkRecord, date, form, group, id, list, number, option, optional, text, time, words, type Schema } from './schema';

interface Thing {
  readonly id: string;
  readonly name: string;
  readonly day: string;
  readonly at?: string;
  readonly kg: number;
  readonly unit?: 'g' | 'piece';
  readonly source: 'manual' | `bank:${string}`;
  readonly price: { readonly cents: number; readonly currency: string };
  readonly tags?: readonly string[];
  readonly raw?: Record<string, string>;
}

const THING: Schema<Thing> = {
  id: id(),
  name: text(),
  day: date(),
  at: optional(time()),
  kg: number(),
  unit: optional(option(['g', 'piece'])),
  source: form(/^(manual|bank:.+)$/),
  price: group({ cents: number(), currency: text() }),
  tags: optional(list<string>()),
  raw: anything(),
};
const thing = { id: 'a', name: 'Milk', day: '2026-12-31', kg: 1.5, source: 'manual', price: { cents: 109, currency: 'EUR' } };
const check = (changes: object) => checkRecord(THING, { ...thing, ...changes });

describe('a schema', () => {
  it('takes a good record as it is, with columns it does not know', () => {
    expect(check({ note: 'mine', tags: '["x"]', unit: 'g', at: '2026-12-31T06:30:00.000Z' })).toEqual({
      value: { ...thing, note: 'mine', tags: ['x'], unit: 'g', at: '2026-12-31T06:30:00.000Z' },
    });
  });

  it('puts right what only looks different', () => {
    expect(check({ id: 12, name: 7, kg: ' 64.7 ' })).toMatchObject({ value: { id: '12', name: '7', kg: 64.7 } });
    expect(check({ name: '' })).toMatchObject({ value: { name: '' } });
    expect(check({ name: undefined })).toMatchObject({ value: { name: '' } });
    // What Google Sheets makes of 2026-12-31, and of 2026-12-31 06:30.
    expect(check({ day: 46387, at: 46387.270833333336 })).toMatchObject({ value: { day: '2026-12-31', at: '2026-12-31T06:30:00.000Z' } });
  });

  it.each([
    [{ id: '' }, 'missing', 'id'],
    [{ kg: undefined }, 'missing', 'kg'],
    [{ kg: '64,7' }, 'number', 'kg'],
    [{ kg: true }, 'number', 'kg'],
    [{ day: '31.12.2026' }, 'date', 'day'],
    [{ day: '2026-02-30' }, 'date', 'day'],
    [{ day: 7 }, 'date', 'day'],
    [{ at: 'yesterday' }, 'date', 'at'],
    [{ unit: 'kilo' }, 'option', 'unit'],
    [{ source: 'bank' }, 'option', 'source'],
    [{ price: { cents: 'x', currency: 'EUR' } }, 'number', 'price.cents'],
    [{ price: undefined }, 'missing', 'price.cents'],
    [{ tags: '[1' }, 'list', 'tags'],
    [{ tags: '{}' }, 'list', 'tags'],
  ])('says what is wrong with %o', (changes, problem, column) => {
    expect(check(changes)).toEqual({ problem, column });
  });

  it('reads words typed by hand', () => {
    expect([words().read('["a","b"]'), words().read('milk'), words().read('')]).toEqual([{ value: ['a', 'b'] }, { value: ['milk'] }, { value: [] }]);
  });

  it('must match its record exactly, or the code does not compile', () => {
    interface Small {
      readonly id: string;
      readonly kg?: number;
    }
    const right: Schema<Small> = { id: id(), kg: optional(number()) };
    // @ts-expect-error: kg may be left out
    const strict: Schema<Small> = { id: id(), kg: number() };
    // @ts-expect-error: kg is a number
    const other: Schema<Small> = { id: id(), kg: optional(text()) };
    // @ts-expect-error: kg is forgotten
    const short: Schema<Small> = { id: id() };
    // @ts-expect-error: there is no such property
    const long: Schema<Small> = { ...right, id: id(), lb: number() };
    expect([strict, other, short, long]).toHaveLength(4);
  });
});
