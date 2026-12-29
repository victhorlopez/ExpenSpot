import { SessionExpiredError } from '../google/SheetsClient';
import type { GeminiTransport } from './GeminiReceiptParser';

interface RunResponse {
  response?: { result?: { status: number; body: string } };
  error?: { message?: string; details?: { errorMessage?: string }[] };
}

/**
 * Production: the user's Apps Script relay (apps-script/Relay.gs) calls Gemini with
 * the key kept in its Script Properties, so the key is never in the browser.
 */
export const geminiViaAppsScript =
  (accessToken: string, scriptId: string): GeminiTransport =>
  async (model, request) => {
    const res = await fetch(`https://script.googleapis.com/v1/scripts/${encodeURIComponent(scriptId)}:run`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ function: 'gemini', parameters: [model, request] }),
    });
    if (res.status === 401) throw new SessionExpiredError();
    const json = (await res.json().catch(() => ({}))) as RunResponse;
    // The relay runs only for the account that deployed it ("executionApi: MYSELF"):
    // anyone else gets 403/404, and retrying later will not help.
    if (res.status === 403 || res.status === 404)
      throw new Error(
        'Google refused to run the ticket reader. It only works for the Google account that set up the ExpenSpot ' +
          'relay; if that is you, sign out and in again to grant the permission.',
      );
    if (!res.ok) throw new Error(`Apps Script API error ${res.status}: ${json.error?.message ?? res.statusText}`);
    const scriptError = json.error?.details?.[0]?.errorMessage;
    if (scriptError) throw new Error(`Gemini relay failed: ${scriptError}`);
    const result = json.response?.result;
    if (!result) throw new Error('Gemini relay returned nothing.');
    return result;
  };

/** Local development: Vite's dev server adds GEMINI_API_KEY from .env.local (see vite.config.ts). */
export const geminiViaDevProxy: GeminiTransport = async (model, request) => {
  const res = await fetch(`/gemini-dev/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(request),
  });
  return { status: res.status, body: await res.text() };
};
