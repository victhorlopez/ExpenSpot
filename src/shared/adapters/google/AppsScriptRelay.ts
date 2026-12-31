// Runs functions of the user's own Apps Script project, called with the Apps Script
// API (scripts.run) and the signed-in Google token. It reaches services the browser
// cannot, and keeps their keys out of it.
// The script's source is in /apps-script; see the README for deployment.
import { SharedError, type AppError } from '../../domain/appError';
import { SessionExpiredError } from './SheetsClient';

interface RunResponse<T> {
  response?: { result?: T };
  error?: { message?: string; details?: { errorMessage?: string }[] };
}

/** Runs one function of the relay script. The caller's errors say what it was for. */
export const runScript = async <T>(
  accessToken: string,
  scriptId: string,
  name: string,
  parameters: unknown[],
  errors: { denied: () => AppError; failed: (reason: string) => AppError },
): Promise<T | undefined> => {
  const res = await fetch(`https://script.googleapis.com/v1/scripts/${encodeURIComponent(scriptId)}:run`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ function: name, parameters }),
  });
  if (res.status === 401) throw new SessionExpiredError();
  const json = (await res.json().catch(() => ({}))) as RunResponse<T>;
  if (res.status === 403) throw errors.denied();
  if (!res.ok) throw new SharedError('appsScriptApi', { status: res.status, reason: json.error?.message ?? res.statusText });
  const scriptError = json.error?.details?.[0]?.errorMessage ?? json.error?.message;
  if (scriptError) throw errors.failed(scriptError);
  return json.response?.result;
};
