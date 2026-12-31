import { afterEach, describe, expect, it, vi } from 'vitest';
import { createFitServices } from './createFitServices';
import { demoFitStores } from './stores';

afterEach(() => vi.unstubAllGlobals());

const openOffline = (names: readonly string[]) => {
  const saved = new Map(names.map((k) => [`expenspot:fit:a@b.c:${k}`, '{"records":[],"waiting":[]}']));
  vi.stubGlobal('localStorage', { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v), removeItem: (k: string) => saved.delete(k) });
  return createFitServices({ stores: demoFitStores(), profile: 'p', demo: false, lastEmail: 'a@b.c' });
};

describe('FitSpot offline', () => {
  it('still opens on a device whose copy is from before there were foods or meal presets', async () => {
    const { fitOffline, diet } = openOffline(['routine', 'log', 'weights', 'profile']);
    expect(fitOffline).toBe(true);
    expect(await diet.foods()).toEqual([]);
    expect(await diet.presets()).toEqual([]);
  });

  it('needs the rest of the copy', () => {
    expect(openOffline(['routine', 'log', 'weights']).fitOffline).toBe(false);
  });
});
