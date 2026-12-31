import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Keeps the apps apart: which folder of src/ may import from which. See Architecture in the README. */
const MAY_IMPORT: Record<string, readonly string[]> = {
  shared: ['shared'],
  financespot: ['financespot', 'shared'],
  fitspot: ['fitspot', 'shared'],
  maxispot: ['maxispot', 'financespot', 'fitspot', 'shared'],
};

const SRC = resolve('src');
const areaOf = (file: string) => relative(SRC, file).split(sep)[0];
const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.(tsx?|css)$/.test(f) && f.includes(sep))
  .map((f) => join(SRC, f));

/** Every relative path a file imports, in any form: from, import, import() and @import. */
const importsOf = (code: string) =>
  [...code.matchAll(/(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.[^'"]+)['"]/g)].map((m) => m[1]);

const forbidden = (file: string, code: string) =>
  importsOf(code).filter((i) => !MAY_IMPORT[areaOf(file)].includes(areaOf(resolve(file, '..', i))));

describe('app boundaries', () => {
  it('knows every folder', () => {
    expect([...new Set(files.map(areaOf))].sort()).toEqual(Object.keys(MAY_IMPORT).sort());
  });

  it('notices an import from the other app', () => {
    const page = join(SRC, 'fitspot/ui/Page.tsx');
    expect(forbidden(page, "import { x } from '../../financespot/domain/money';")).toHaveLength(1);
    expect(forbidden(page, "import { x } from '../../shared/ui/common/today';")).toEqual([]);
  });

  it('FinanceSpot and FitSpot only import shared code, and shared code imports neither', () => {
    expect(files.flatMap((f) => forbidden(f, readFileSync(f, 'utf8')).map((i) => `${relative(SRC, f)}: ${i}`))).toEqual([]);
  });
});
