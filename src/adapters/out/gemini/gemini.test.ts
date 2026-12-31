import { describe, expect, it } from 'vitest';
import { ReceiptParserUnavailableError } from '../../../application/ports/out';
import { linesTotalCents } from '../../../domain/receipt';
import { buildGeminiRequest, fromGeminiJson, GeminiReceiptParser, type GeminiResponse } from './GeminiReceiptParser';

// Shortened from Gemini's real answer for the Lidl ticket in the repo.
const lidl = {
  merchant: 'Lidl',
  totalCents: 2368,
  lines: [
    { description: 'Lachsseite', amountCents: 1770, quantity: 1.332, ocrText: 'Lachsseite m.H.', categoryId: 'meat-fish' },
    { description: 'Coca-Cola Zero', amountCents: 119, ocrText: 'CocaCola Zero', categoryId: 'drinks' },
    { description: 'Pfand', amountCents: 25, ocrText: 'Pfand 0,25 M', categoryId: 'drinks' },
    { description: 'Hackfleisch gemischt', amountCents: 504, ocrText: 'Hackfleisch gemischt', categoryId: 'meat-fish' },
    { description: 'Preisvorteil', amountCents: -50, ocrText: 'Preisvorteil' },
  ],
};

const answer = (ticket: unknown): GeminiResponse => ({
  status: 200,
  body: JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(ticket) }] } }] }),
});
const failure = (status: number): GeminiResponse => ({ status, body: JSON.stringify({ error: { message: `fail ${status}` } }) });
const cats = [{ id: 'drinks', name: 'Drinks' }, { id: 'meat-fish', name: 'Meat & fish' }];

describe('fromGeminiJson', () => {
  it('maps lines, quantities, discounts and categories', () => {
    const r = fromGeminiJson(JSON.stringify(lidl));
    expect(r.merchant).toBe('Lidl');
    expect(r.total?.cents).toBe(2368);
    expect(linesTotalCents(r.lines)).toBe(2368);
    expect(r.lines[0]).toMatchObject({ quantity: 1.332, ocrText: 'Lachsseite m.H.', productCategoryId: 'meat-fish' });
    expect(r.lines.at(-1)).toMatchObject({ amount: { cents: -50 }, productCategoryId: undefined });
  });

  it('drops malformed lines and dates', () => {
    const r = fromGeminiJson(
      JSON.stringify({ date: '29.12.2026', totalCents: 0, lines: [{ description: ' ', amountCents: 1 }, { description: 'x', amountCents: 1.5 }] }),
    );
    expect(r).toMatchObject({ date: undefined, total: undefined, lines: [] });
  });
});

describe('buildGeminiRequest', () => {
  it('limits categoryId to the given ids and lists them in the prompt', () => {
    const req = buildGeminiRequest('AAAA', 'image/jpeg', cats);
    const item = req.generationConfig.responseSchema.properties.lines.items.properties as Record<string, { enum?: string[] }>;
    expect(item.categoryId.enum).toEqual(['drinks', 'meat-fish']);
    expect(req.contents[0].parts[1].text).toContain('meat-fish = Meat & fish');
  });

  it('sends Pfand and Leergut to the deposit category when it exists', () => {
    const text = buildGeminiRequest('AAAA', 'image/jpeg', [...cats, { id: 'deposit', name: 'Pfand / deposit' }]).contents[0].parts[1].text;
    expect(text).toContain('Leergut / Pfandrückgabe');
    expect(text).toContain('Pfand and Leergut lines always go to "deposit"');
    expect(buildGeminiRequest('AAAA', 'image/jpeg', cats).contents[0].parts[1].text).not.toContain('always go to');
  });
});

describe('GeminiReceiptParser', () => {
  const run = async (responses: (GeminiResponse | Error)[]) => {
    const calls: string[] = [];
    const parser = new GeminiReceiptParser(async (model) => {
      calls.push(model);
      const r = responses.shift() ?? failure(503);
      if (r instanceof Error) throw r;
      return r;
    }, undefined, ['lite', 'full']);
    const result = parser.parse(new Blob(['img'], { type: 'image/jpeg' }), cats);
    return { result, calls };
  };

  it('retries once, then falls back to the next model', async () => {
    const { result, calls } = await run([failure(503), failure(429), answer(lidl)]);
    expect((await result).lines).toHaveLength(5);
    expect(calls).toEqual(['lite', 'lite', 'full']);
  });

  it('reports a temporary failure when every model is busy, so the photo can be kept', async () => {
    const { result, calls } = await run([failure(503), failure(503), failure(503), new TypeError('Failed to fetch')]);
    await expect(result).rejects.toBeInstanceOf(ReceiptParserUnavailableError);
    expect(calls).toHaveLength(4);
  });

  it('goes straight to the next model when Google has retired one', async () => {
    const { result, calls } = await run([failure(404), answer(lidl)]);
    expect((await result).lines).toHaveLength(5);
    expect(calls).toEqual(['lite', 'full']);
  });

  it('says so when every model is retired, without offering to retry', async () => {
    const { result, calls } = await run([failure(404), failure(404)]);
    await expect(result).rejects.toThrow('Gemini refused the request: fail 404');
    await expect(result).rejects.not.toBeInstanceOf(ReceiptParserUnavailableError);
    expect(calls).toEqual(['lite', 'full']);
  });

  it('keeps the photo when one model is busy and the other retired', async () => {
    const { result } = await run([failure(503), failure(503), failure(404)]);
    await expect(result).rejects.toBeInstanceOf(ReceiptParserUnavailableError);
  });

  it('does not retry a request Gemini refuses', async () => {
    const { result, calls } = await run([failure(400)]);
    await expect(result).rejects.toThrow('Gemini refused the request: fail 400');
    await expect(result).rejects.not.toBeInstanceOf(ReceiptParserUnavailableError);
    expect(calls).toEqual(['lite']);
  });
});
