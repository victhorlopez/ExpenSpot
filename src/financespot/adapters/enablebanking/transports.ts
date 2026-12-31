import { ExpenseError } from '../../domain/expenseError';
import { runScript } from '../../../shared/adapters/google/AppsScriptRelay';
import type { EnableBankingResponse, EnableBankingTransport } from './EnableBankingConnector';

/** Production: the user's Apps Script relay signs each request with the key in its Script Properties. */
export const enableBankingViaAppsScript = (accessToken: string, scriptId: string): EnableBankingTransport => {
  const run = <T>(name: string, parameters: unknown[]) =>
    runScript<T>(accessToken, scriptId, name, parameters, {
      denied: () => new ExpenseError('enableBankingRelayDenied'),
      failed: (reason) => new ExpenseError('enableBankingRelayFailed', { reason }),
    });
  return {
    ready: async () => (await run<boolean>('enableBankingReady', [])) === true,
    send: async (req) => {
      const res = await run<EnableBankingResponse>('enableBanking', [req]);
      if (!res) throw new ExpenseError('enableBankingRelayFailed', { reason: 'no answer' });
      return res;
    },
  };
};

/** `npm run dev` without Google sign-in: a pretend Enable Banking in the dev server (see simulator.ts). */
export const enableBankingSimulated: EnableBankingTransport = {
  ready: async () => true,
  send: async ({ method, path, body }) => {
    const res = await fetch(`/enable-banking-dev${path}`, { method, body });
    return { status: res.status, body: await res.text() };
  },
};
