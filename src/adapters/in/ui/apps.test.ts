import { describe, expect, it } from 'vitest';
import { appOf, lastAppHash } from './apps';

describe('apps', () => {
  it('knows which app a page belongs to', () => {
    expect(['/', '/transactions', '/shopping/scan', '/fitness'].map((p) => appOf(p).id)).toEqual(Array(4).fill('expenses'));
    expect(['/fit', '/fit/training'].map((p) => appOf(p).id)).toEqual(['fit', 'fit']);
  });

  it('opens the last app used, but never in place of a page that was asked for', () => {
    for (const start of ['', '#', '#/']) expect(lastAppHash(start, 'fit')).toBe('#/fit');
    expect(lastAppHash('#/accounts', 'fit')).toBeUndefined();
    for (const last of ['expenses', 'unknown', null]) expect(lastAppHash('', last)).toBeUndefined();
  });
});
