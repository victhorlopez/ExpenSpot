import { describe, expect, it } from 'vitest';
import { appOf, APPS, HOME_PATH, SETTINGS_PATH } from './apps';

describe('apps', () => {
  it('knows which app a page belongs to', () => {
    expect(['/overview', '/transactions', '/shopping/scan', '/fitness'].map((p) => appOf(p)?.id)).toEqual(Array(4).fill('expenses'));
    expect(['/fit', '/fit/training'].map((p) => appOf(p)?.id)).toEqual(['fit', 'fit']);
    expect([HOME_PATH, SETTINGS_PATH].map(appOf)).toEqual([undefined, undefined]);
  });

  it('opens each app on a page of its own', () => {
    for (const app of APPS) expect(appOf(app.path)).toBe(app);
  });
});
