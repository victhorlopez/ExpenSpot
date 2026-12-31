// Zepp Life's weights from the API its own app uses. It is not official and may change without notice.
import type { ScaleRecords } from '../../application/ports/out';
import { FitError } from '../../domain/fitError';
import type { WeighIn } from '../../domain/health';
import { runScript } from '../../../shared/adapters/google/AppsScriptRelay';
import { zeppWeighIn } from './zeppRecords';

/** One page of records up to a time in epoch seconds. Status 0: the token is not in the relay. */
export type ZeppTransport = (toTime: number) => Promise<{ status: number; body: string }>;

interface Page {
  items?: { weightType?: number; generatedTime?: number; summary?: Record<string, unknown> }[];
  next?: number;
}

const MAX_PAGES = 50;

/** The relay adds the user id and token from its Script Properties, so they are never in the browser. */
export const zeppViaAppsScript =
  (accessToken: string, scriptId: string): ZeppTransport =>
  async (toTime) => {
    const res = await runScript<{ status: number; body: string }>(accessToken, scriptId, 'zeppWeights', [toTime], {
      denied: () => new FitError('zeppRelayDenied'),
      failed: (reason) => new FitError('zeppRelayFailed', { reason }),
    });
    if (!res) throw new FitError('zeppRelayFailed', { reason: 'no answer' });
    return res;
  };

const parse = (body: string): Page => {
  try {
    return (JSON.parse(body) ?? {}) as Page;
  } catch {
    return {};
  }
};

export const zeppApi = (send: ZeppTransport, now: () => number = Date.now): ScaleRecords => ({
  async since(from) {
    const found = new Map<string, WeighIn>();
    let toTime = Math.floor(now() / 1000);
    for (let page = 0; page < MAX_PAGES; page++) {
      const { status, body } = await send(toTime);
      if (status === 0) throw new FitError('zeppNotSetUp');
      if (status === 401 || status === 403) throw new FitError('zeppToken');
      const { items, next } = parse(body);
      if (status !== 200 || !Array.isArray(items)) throw new FitError('zeppFailed', { status, reason: body.slice(0, 200) });
      for (const { weightType, generatedTime, summary } of items) {
        // Other types are not the person's own weight.
        const weighIn = weightType ? undefined : zeppWeighIn(Number(generatedTime) * 1000, (name) => summary?.[name]);
        if (weighIn && Date.parse(weighIn.time) >= from) found.set(weighIn.id, weighIn);
      }
      if (!items.length || !next || next <= 0 || next >= toTime || next * 1000 < from) break;
      toTime = next;
    }
    return [...found.values()];
  },
});
