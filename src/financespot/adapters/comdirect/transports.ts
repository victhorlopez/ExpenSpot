import { runScript } from '../../../shared/adapters/google/AppsScriptRelay';
import { ExpenseError } from '../../domain/expenseError';
import type { HttpRequest, HttpResponse, HttpTransport } from './ComdirectConnector';

/** Through the user's relay: the browser cannot call api.comdirect.de itself because comdirect refuses cross-site requests. */
export const comdirectViaAppsScript =
  (accessToken: string, scriptId: string): HttpTransport =>
  async (req: HttpRequest) => {
    const result = await runScript<HttpResponse>(accessToken, scriptId, 'relay', [req], {
      denied: () => new ExpenseError('comdirectRelayDenied'),
      failed: (reason) => new ExpenseError('comdirectRelayFailed', { reason }),
    });
    if (!result) throw new ExpenseError('comdirectRelayEmpty');
    return result;
  };
