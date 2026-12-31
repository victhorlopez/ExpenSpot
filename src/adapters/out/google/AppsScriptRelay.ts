// Sends comdirect requests through the user's own Apps Script project, called with
// the Apps Script API (scripts.run) and the signed-in Google token. The browser
// cannot call api.comdirect.de itself because comdirect refuses cross-site requests.
// The script's source is in /apps-script; see the README for deployment.
import { AppError, type ErrorCode } from '../../../domain/appError';
import type { HttpRequest, HttpResponse, HttpTransport } from '../comdirect/ComdirectConnector';
import { SessionExpiredError } from './SheetsClient';

interface RunResponse<T> {
  response?: { result?: T };
  error?: { message?: string; details?: { errorMessage?: string }[] };
}

/** Runs one function of the relay script. The error codes say whose relay it was. */
export const runScript = async <T>(
  accessToken: string,
  scriptId: string,
  name: string,
  parameters: unknown[],
  codes: { denied: ErrorCode; failed: ErrorCode },
): Promise<T | undefined> => {
  const res = await fetch(`https://script.googleapis.com/v1/scripts/${encodeURIComponent(scriptId)}:run`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ function: name, parameters }),
  });
  if (res.status === 401) throw new SessionExpiredError();
  const json = (await res.json().catch(() => ({}))) as RunResponse<T>;
  if (res.status === 403) throw new AppError(codes.denied);
  if (!res.ok) throw new AppError('appsScriptApi', { status: res.status, reason: json.error?.message ?? res.statusText });
  const scriptError = json.error?.details?.[0]?.errorMessage ?? json.error?.message;
  if (scriptError) throw new AppError(codes.failed, { reason: scriptError });
  return json.response?.result;
};

export const appsScriptRelay =
  (accessToken: string, scriptId: string): HttpTransport =>
  async (req: HttpRequest) => {
    const result = await runScript<HttpResponse>(accessToken, scriptId, 'relay', [req], {
      denied: 'comdirectRelayDenied',
      failed: 'comdirectRelayFailed',
    });
    if (!result) throw new AppError('comdirectRelayEmpty');
    return result;
  };
