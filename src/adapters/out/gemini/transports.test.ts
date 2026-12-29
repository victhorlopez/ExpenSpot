import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReceiptParserUnavailableError } from '../../../application/ports/out';
import { GeminiReceiptParser } from './GeminiReceiptParser';
import { geminiViaAppsScript } from './transports';

describe('geminiViaAppsScript', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('explains a relay that refuses this account, and does not offer to retry', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: { message: 'denied' } }), { status: 403 }));
    const parser = new GeminiReceiptParser(geminiViaAppsScript('token', 'script'));
    const result = parser.parse(new Blob(['x'], { type: 'image/jpeg' }), []);
    await expect(result).rejects.toThrow(/only works for the Google account that set up/);
    await expect(result).rejects.not.toBeInstanceOf(ReceiptParserUnavailableError);
  });
});
