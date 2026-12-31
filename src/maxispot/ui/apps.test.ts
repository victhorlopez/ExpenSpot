import { describe, expect, it } from 'vitest';
import { appOf, APPS } from './apps';

describe('apps', () => {
  it('knows which app a page belongs to', () => {
    expect(['/overview', '/transactions', '/shopping/scan', '/fitness'].map((p) => appOf(p).id)).toEqual(Array(4).fill('expenses'));
    expect(['/fit', '/fit/training'].map((p) => appOf(p).id)).toEqual(['fit', 'fit']);
  });

  it('opens each app on a page of its own, not on the landing page', () => {
    for (const app of APPS) {
      expect(app.path).not.toBe('/');
      expect(appOf(app.path)).toBe(app);
    }
  });
});
