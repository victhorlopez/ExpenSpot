import { describe, expect, it } from 'vitest';
import { linesTotalCents } from './receipt';
import { parseReceiptText } from './receiptText';

// Typed from the layout of real tickets, with OCR-style noise. Real photo fixtures still to come.
const LIDL = `
LIDL
Lidl sagt Danke
Musterstraße 1
12345 Berlin
                         EUR
Bananen                  1,29 A
H-Milch 3,5%             1,09 A
Gouda jung               2,29 A
  2 x 0,79
Joghurt Natur            1,58 A
Pfand 0,25               0,25 A
Preisvorteil            -0,30 A
-------------------------------
zu zahlen                6,20
Kartenzahlung            6,20
MWST%  MWST   + Netto  = Brutto
A 7%   0,41     5,79     6,20
21.12.26   14:32
`;

const REWE = `
REWE Markt GmbH
Hauptstr. 5, 10115 Berlin
                         EUR
BIO VOLLKORNBROT         1,79 B
CHIPS PAPRIKA            1,79 B
SPUELMITTEL              0,95 A
MINERALWASSER            0,98 B
   2 Stk x  0,49
LEERGUT                  0,50 -
-------------------------------
SUMME           EUR      5,01
Geg. EC-Cash    EUR      5,01
Datum: 03.12.2026  Uhrzeit: 18:05
`;

const EDEKA = `
EDEKA Center
Tomaten                  1,99 A
Hähnchenbrust            6,49 A
Schokolade               1,49 A
Summe EUR                9,97
Bar                     20,00
Rückgeld                10,03
09.12.2026 10:11
`;

describe('parseReceiptText', () => {
  it('reads a Lidl ticket: quantities, deposit, discount, total, date', () => {
    const r = parseReceiptText(LIDL);
    expect(r.merchant).toBe('Lidl');
    expect(r.date).toBe('2026-12-21');
    expect(r.total?.cents).toBe(620);
    expect(r.lines.map((l) => [l.description, l.amount.cents])).toEqual([
      ['Bananen', 129], ['H-Milch 3,5%', 109], ['Gouda jung', 229], ['Joghurt Natur', 158], ['Pfand 0,25', 25], ['Preisvorteil', -30],
    ]);
    expect(r.lines[3].quantity).toBeUndefined();
    expect(r.lines[2].quantity).toBe(2);
    expect(linesTotalCents(r.lines)).toBe(620);
  });

  it('reads a REWE ticket: quantity below the item, deposit return', () => {
    const r = parseReceiptText(REWE);
    expect(r.merchant).toBe('REWE');
    expect(r.date).toBe('2026-12-03');
    expect(r.total?.cents).toBe(501);
    expect(r.lines.find((l) => l.description === 'MINERALWASSER')?.quantity).toBe(2);
    expect(r.lines.at(-1)).toMatchObject({ description: 'LEERGUT', amount: { cents: -50 } });
    expect(linesTotalCents(r.lines)).toBe(501);
  });

  it('reads an EDEKA ticket and ignores payment lines', () => {
    const r = parseReceiptText(EDEKA);
    expect(r.merchant).toBe('EDEKA');
    expect(r.total?.cents).toBe(997);
    expect(r.lines).toHaveLength(3);
  });

  it('fixes OCR letter/digit mix-ups in prices', () => {
    const r = parseReceiptText('Butter   2,O9 A\nSumme 2,09');
    expect(r.lines[0].amount.cents).toBe(209);
  });
});
