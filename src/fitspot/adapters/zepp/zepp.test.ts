import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { zeppApi } from './ZeppApi';

const item = (generatedTime: number, weight: number, more: object = {}, weightType = 0) => ({ weightType, generatedTime, summary: { weight, ...more } });
const pages = (...answers: { status?: number; body: unknown }[]) => {
  const asked: number[] = [];
  return {
    asked,
    api: zeppApi(async (toTime) => {
      asked.push(toTime);
      const { status = 200, body } = answers[asked.length - 1];
      return { status, body: typeof body === 'string' ? body : JSON.stringify(body) };
    }, () => 1_800_000_000_000),
  };
};

describe('zeppApi', () => {
  it('reads page after page, leaving out what is no weight of the person', async () => {
    const { api, asked } = pages(
      { body: { items: [item(1_799_000_000, 80.456, { fatRate: 17.013, muscleRate: 60.1, boneMass: 0 }), item(1_798_900_000, 4.2), item(1_798_800_000, 70, {}, 1)], next: 1_798_000_000 } },
      { body: { items: [item(1_797_000_000, 81)], next: -1 } },
    );
    expect(await api.since(0)).toEqual([
      { id: 'zepp:1799000000', time: '2027-01-03T18:13:20.000Z', kg: 80.46, fatPct: 17.01, muscleKg: 60.1 },
      { id: 'zepp:1797000000', time: '2026-12-11T14:40:00.000Z', kg: 81 },
    ]);
    expect(asked).toEqual([1_800_000_000, 1_798_000_000]);
  });

  it('stops at the time asked for, and when the pages do not go on', async () => {
    const recent = pages({ body: { items: [item(1_799_000_000, 80), item(1_797_000_000, 81)], next: 1_796_000_000 } });
    expect(await recent.api.since(1_798_000_000_000)).toHaveLength(1);
    expect(recent.asked).toHaveLength(1);
    const stuck = pages({ body: { items: [item(1_799_000_000, 80)], next: 1_800_000_000 } });
    expect(await stuck.api.since(0)).toHaveLength(1);
  });

  it.each([
    [{ status: 0, body: '' }, 'zeppNotSetUp'],
    [{ status: 401, body: '' }, 'zeppToken'],
    [{ status: 500, body: 'oops' }, 'zeppFailed'],
    [{ status: 200, body: '<html>' }, 'zeppFailed'],
  ])('says what went wrong: %o', async (answer, code) => {
    await expect(pages(answer).api.since(0)).rejects.toMatchObject({ code });
  });
});

describe('the relay', () => {
  const run = (props: Record<string, string>, toTime: unknown) => {
    const calls: { url: string; options: { method: string; headers: Record<string, string> } }[] = [];
    const context = {
      PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props[k] ?? null }) },
      UrlFetchApp: {
        fetch: (url: string, options: (typeof calls)[number]['options']) => {
          calls.push({ url, options });
          return { getResponseCode: () => 200, getContentText: () => '{}' };
        },
      },
      toTime,
    };
    const result = runInNewContext(`${readFileSync('apps-script/Relay.gs', 'utf8')}\nzeppWeights(toTime)`, context) as { status: number };
    return { calls, status: result.status };
  };
  const props = { ZEPP_USER_ID: ' 123 ', ZEPP_APP_TOKEN: ' secret ' };

  it('only reads weight records, from Zepp', () => {
    const { calls } = run(props, 1_800_000_000);
    expect(calls[0].url).toBe('https://api-mifit.zepp.com/users/123/members/-1/weightRecords?limit=200&toTime=1800000000');
    expect(calls[0].options).toMatchObject({ method: 'get', headers: { apptoken: 'secret', appPlatform: 'web', appname: 'com.xiaomi.hm.health' } });
    expect(run({ ...props, ZEPP_HOST: 'api-mifit-us3.zepp.com' }, 1).calls[0].url).toContain('https://api-mifit-us3.zepp.com/users/');
  });

  it('refuses anything else', () => {
    expect(run({}, 1)).toEqual({ calls: [], status: 0 });
    expect(() => run(props, '1&x=2')).toThrow();
    expect(() => run({ ...props, ZEPP_USER_ID: '1/../2' }, 1)).toThrow();
    expect(() => run({ ...props, ZEPP_HOST: 'api-mifit.zepp.com.evil.example' }, 1)).toThrow();
  });
});
