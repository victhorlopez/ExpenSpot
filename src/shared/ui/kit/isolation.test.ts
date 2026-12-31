import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Keeps the look replaceable: styling stays inside the kit, and the kit knows
 * nothing about the app. See README.md in this folder.
 */
const SRC = resolve('src');
const UI = ['shared', 'financespot', 'fitspot', 'maxispot'].map((area) => join(SRC, area, 'ui'));
const KIT = join(SRC, 'shared/ui/kit');

const inside = (dir: string, file: string) => !relative(dir, file).startsWith('..');
const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .map((f) => join(SRC, f))
  .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));
const kitFiles = files.filter((f) => inside(KIT, f));
const appFiles = files.filter((f) => !inside(KIT, f));

const importsOf = (code: string) =>
  [...code.matchAll(/^\s*(?:import|export)\s+(?:[^'"=;]*?\sfrom\s+)?['"]([^'"]+)['"]|\bimport\(\s*['"]([^'"]+)['"]/gm)].map((m) => m[1] ?? m[2]);

/** Lists "file: problem" for every hit, so a failure says what to fix. */
const problems = (list: string[], find: (code: string, file: string) => string[]) =>
  list.flatMap((f) => find(readFileSync(f, 'utf8'), f).map((p) => `${relative(SRC, f)}: ${p}`));

const COLOR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch|oklab|lab|lch|color-mix)\(/gi;

describe('UI kit isolation', () => {
  it('finds the files to check', () => {
    expect(kitFiles.length).toBeGreaterThan(5);
    expect(appFiles.length).toBeGreaterThan(20);
  });

  it('pages only use @kit, React, the router and the list virtualizer', () => {
    const allowed = ['@kit', 'react', 'react-router', '@tanstack/react-virtual'];
    const ui = appFiles.filter((f) => UI.some((dir) => inside(dir, f)));
    expect(problems(ui, (code) => importsOf(code).filter((i) => !i.startsWith('.') && !allowed.includes(i)))).toEqual([]);
  });

  it('nothing outside the kit reaches into it', () => {
    expect(
      problems(appFiles, (code, f) =>
        importsOf(code).filter((i) => i.startsWith('@kit/') || (i.startsWith('.') && inside(KIT, resolve(f, '..', i)))),
      ),
    ).toEqual([]);
  });

  it('pages contain no colours, theme variables or inline styles', () => {
    const ui = appFiles.filter((f) => UI.some((dir) => inside(dir, f)));
    expect(problems(ui, (code) => [...(code.match(COLOR) ?? []), ...(code.match(/\bstyle=|var\(--/g) ?? [])])).toEqual([]);
  });

  it('every layout.css is layout only', () => {
    const looks = /var\(--|--[\w-]+\s*:|data-slot|\b(?:color|background|border|box-shadow|outline|font-family|font-size|font-weight)[\w-]*\s*:/g;
    const css = (code: string) => {
      const rules = code.replace(/\/\*[\s\S]*?\*\//g, '');
      return [...(rules.match(COLOR) ?? []), ...(rules.match(looks) ?? [])];
    };
    expect(problems(['shared', 'financespot', 'fitspot'].map((area) => join(SRC, area, 'ui/layout.css')), css)).toEqual([]);
  });

  it('the kit imports nothing from the app or its router', () => {
    expect(
      problems(kitFiles, (code, f) =>
        importsOf(code).filter((i) => i === 'react-router' || (i.startsWith('.') && !inside(KIT, resolve(f, '..', i)))),
      ),
    ).toEqual([]);
  });

  it('design values are only in theme.css', () => {
    const own = kitFiles.filter((f) => !inside(join(KIT, 'shadcn'), f));
    expect(problems([...own, join(KIT, 'kit.css')], (code) => (code.match(COLOR) ?? []).filter((c) => c !== 'color-mix('))).toEqual([]);
  });
});
