import { SharedError } from '../../../shared/domain/appError';
import { ExpenseError } from '../../domain/expenseError';
import { SessionExpiredError } from '../../../shared/adapters/google/SheetsClient';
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
      throw new ExpenseError('geminiRelayDenied');
    if (!res.ok) throw new SharedError('appsScriptApi', { status: res.status, reason: json.error?.message ?? res.statusText });
    const scriptError = json.error?.details?.[0]?.errorMessage;
    if (scriptError) throw new ExpenseError('geminiRelayFailed', { reason: scriptError });
    const result = json.response?.result;
    if (!result) throw new ExpenseError('geminiRelayEmpty');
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
