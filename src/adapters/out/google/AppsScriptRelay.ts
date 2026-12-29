// Sends comdirect requests through the user's own Apps Script project, called with
// the Apps Script API (scripts.run) and the signed-in Google token. The browser
// cannot call api.comdirect.de itself because comdirect refuses cross-site requests.
// The script's source is in /apps-script; see the README for deployment.
import type { HttpRequest, HttpResponse, HttpTransport } from '../comdirect/ComdirectConnector';
import { SessionExpiredError } from './SheetsClient';

interface RunResponse {
  done?: boolean;
  response?: { result?: HttpResponse };
  error?: { message?: string; details?: { errorMessage?: string }[] };
}

export const appsScriptRelay =
  (accessToken: string, scriptId: string): HttpTransport =>
  async (req: HttpRequest) => {
    const res = await fetch(`https://script.googleapis.com/v1/scripts/${encodeURIComponent(scriptId)}:run`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ function: 'relay', parameters: [req] }),
    });
    if (res.status === 401) throw new SessionExpiredError();
    const json = (await res.json().catch(() => ({}))) as RunResponse;
    if (res.status === 403)
      throw new Error(
        'Google refused to run the comdirect relay. Sign out and in again to grant the new permission, ' +
          'and check the script is deployed as an API executable in the same Cloud project.',
      );
    if (!res.ok) throw new Error(`Apps Script API error ${res.status}: ${json.error?.message ?? res.statusText}`);
    const scriptError = json.error?.details?.[0]?.errorMessage;
    if (scriptError) throw new Error(`comdirect relay failed: ${scriptError}`);
    const result = json.response?.result;
    if (!result) throw new Error('comdirect relay returned nothing.');
    return result;
  };
