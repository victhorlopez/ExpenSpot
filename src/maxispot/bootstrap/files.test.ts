import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EXPENSE_PLACES } from '../../financespot/bootstrap/stores';
import { createFitServices, fitChangesWaiting } from '../../fitspot/bootstrap/createFitServices';
import { FIT_PLACES, openFitStores } from '../../fitspot/bootstrap/stores';
import type { WeighIn } from '../../fitspot/domain/health';
import { FakeGoogle, fakeStorage } from '../../shared/adapters/google/fakeGoogle';
import type { GoogleSession } from '../../shared/adapters/google/GoogleAuth';
import type { Cell } from '../../shared/adapters/google/rows';
import { tabsOf } from '../../shared/bootstrap/stores';
import { FINANCE_FILE, FIT_FILE, localStore, openFinanceFile, openFitFile, openSettingsFile, SETTINGS_FILE } from './files';

const EMAIL = 'me@example.com';
let google: FakeGoogle;
let n = 0;
/** Each sign-in has its own token. */
const signIn = (email = EMAIL): GoogleSession => ({ accessToken: `token-${++n}`, expiresAt: 0, user: { email, name: 'Me' } });

const WEIGHTS: Cell[][] = [
  ['id', 'time', 'kg', 'fatPct'],
  ['zepp:1', '2026-12-30T06:30:00.000Z', 64.7, 17.01],
  ['typed', '2026-12-31T06:30:00.000Z', 64.4, ''],
];
const LOG: Cell[][] = [['id', 'date', 'done'], ['2026-12-30', '2026-12-30', true], ['', '', ''], ['2026-12-31', '2026-12-31', false]];
const PROFILE: Cell[][] = [['field', 'value'], ['firstSignIn', '2026-01-01T00:00:00.000Z']];

/** The one file from before, with every app's tabs. */
const addOldFile = (more: Parameters<FakeGoogle['add']>[0] = {}) => {
  const tabs = Object.fromEntries([...tabsOf(EXPENSE_PLACES), ...tabsOf(FIT_PLACES)].map((t) => [t, [] as Cell[][]]));
  return google.add({ name: 'ExpenSpot', appProperties: { expenspot: 'v1' }, tabs: { ...tabs, Profile: PROFILE, Weights: WEIGHTS, TrainingLog: LOG, Accounts: [['id', 'name'], ['a', 'Bank']] }, ...more });
};
const settled = () => vi.waitFor(() => expect(google.files.find((f) => f.appProperties.expenspot)?.appProperties.maxispot).toBe('finance'));
/** Google gives rows back without the empty cells at their end. */
const asRead = (rows: Cell[][]) => rows.map((row) => row.slice(0, row.reduce((n: number, c, i) => (c === '' ? n : i + 1), 0)));
const folder = () => google.named('MyAppSpot');

beforeEach(() => {
  google = new FakeGoogle();
  vi.stubGlobal('localStorage', fakeStorage());
  vi.stubGlobal('fetch', google.fetch);
});
afterEach(() => void vi.unstubAllGlobals());

describe('a new user', () => {
  it('gets a folder with a file per app, each with only its own tabs', async () => {
    const session = signIn();
    await Promise.all([openSettingsFile(session), openFinanceFile(session), openFitFile(session)]);
    await settled();
    expect(google.files.map((f) => f.name).sort()).toEqual(['MyAppSpot', FINANCE_FILE.title, FIT_FILE.title, SETTINGS_FILE.title]);
    for (const { title, tabs } of [FINANCE_FILE, FIT_FILE, SETTINGS_FILE]) {
      expect(google.named(title).parents).toEqual([folder().id]);
      expect(google.named(title).tabs.map((t) => t.title)).toEqual([...tabs]);
    }
  });

  it('keeps what was saved before signing in', async () => {
    await localStore<WeighIn>(FIT_PLACES.weighIns).save({ id: 'w', time: '2026-12-31T06:30:00.000Z', kg: 70 });
    const { stores } = await openFitFile(signIn());
    expect(await stores.weighIns.list()).toEqual([{ id: 'w', time: '2026-12-31T06:30:00.000Z', kg: 70 }]);
    expect(google.rows(FIT_FILE.title, 'Weights')).toHaveLength(2);
  });
});

describe('the file from before', () => {
  it('becomes FinanceSpot’s: renamed and moved, with its data untouched', async () => {
    const old = addOldFile();
    const before = structuredClone(old.tabs);
    const { stores } = await openFinanceFile(signIn());
    await settled();
    expect(old.name).toBe(FINANCE_FILE.title);
    expect(old.parents).toEqual([folder().id]);
    expect(old.tabs).toEqual(before);
    expect(await stores.accounts.list()).toEqual([{ id: 'a', name: 'Bank' }]);
  });

  it('keeps a name and a folder the user chose, also later', async () => {
    const old = addOldFile({ name: 'My money', parents: ['my-folder'] });
    await openFinanceFile(signIn());
    await settled();
    expect(old).toMatchObject({ name: 'My money', parents: ['my-folder'] });
    old.name = 'ExpenSpot';
    await openFinanceFile(signIn());
    await new Promise((r) => setTimeout(r));
    expect(old.name).toBe('ExpenSpot');
  });

  it('stays where it is when Google does not say where that is', async () => {
    google.hidesParents = true;
    const old = addOldFile();
    await openFinanceFile(signIn());
    await settled();
    expect(old).toMatchObject({ name: FINANCE_FILE.title, parents: ['top-folder'] });
  });

  it('gives FitSpot its tabs, once, and keeps the old ones', async () => {
    const old = addOldFile();
    const before = structuredClone(old.tabs);
    const { stores } = await openFitFile(signIn());
    expect(google.rows(FIT_FILE.title, 'Weights')).toEqual(asRead(WEIGHTS));
    expect((await stores.weighIns.list()).map((w) => w.kg)).toEqual([64.7, 64.4]);
    expect(await stores.trainingLog.list()).toHaveLength(2);
    expect(old.tabs).toEqual(before);

    await stores.weighIns.save({ id: 'new', time: '2027-01-01T06:30:00.000Z', kg: 64 });
    await stores.weighIns.remove('typed');
    const again = await openFitFile(signIn());
    expect((await again.stores.weighIns.list()).map((w) => w.id)).toEqual(['zepp:1', 'new']);
    expect(old.tabs).toEqual(before);
  });

  it('starts the move over when it stopped halfway', async () => {
    addOldFile();
    google.fail = (r) => (r.startsWith('PUT') && r.includes('Weights') ? 500 : undefined);
    await expect(openFitFile(signIn())).rejects.toMatchObject({ code: 'googleApi' });
    expect(google.rows(FIT_FILE.title, 'TrainingLog')).toEqual(asRead(LOG));
    google.fail = () => undefined;
    // Changed meanwhile by a device that still has the old version.
    google.rows('ExpenSpot', 'TrainingLog')!.push(['2027-01-01', '2027-01-01', true]);
    const { stores } = await openFitFile(signIn());
    expect(await stores.trainingLog.list()).toHaveLength(3);
    expect(await stores.weighIns.list()).toHaveLength(2);
    expect(google.files.filter((f) => f.name === FIT_FILE.title)).toHaveLength(1);
  });

  it('does not use the new file when the copy differs', async () => {
    addOldFile();
    const { fetch } = google;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const res = await fetch(url, init);
      if (init?.method === 'PUT' && url.includes('Weights')) google.rows(FIT_FILE.title, 'Weights')!.pop();
      return res;
    });
    await expect(openFitFile(signIn())).rejects.toMatchObject({ code: 'moveIncomplete' });
    expect(google.named(FIT_FILE.title).appProperties.ready).toBeUndefined();
  });

  it('does not start FitSpot empty when the old file cannot be read', async () => {
    const old = addOldFile();
    google.fail = (r) => (r.includes(old.id) ? 503 : undefined);
    await expect(openFitFile(signIn())).rejects.toMatchObject({ code: 'googleApi' });
    google.fail = () => undefined;
    expect(await (await openFitFile(signIn())).stores.weighIns.list()).toHaveLength(2);
  });

  it('gives the settings their profile', async () => {
    addOldFile();
    await openSettingsFile(signIn());
    expect(google.rows(SETTINGS_FILE.title, 'Profile')).toContainEqual(['firstSignIn', '2026-01-01T00:00:00.000Z']);
    await openSettingsFile(signIn());
    expect(google.rows(SETTINGS_FILE.title, 'Profile')).toContainEqual(['firstSignIn', '2026-01-01T00:00:00.000Z']);
  });
});

describe('the version of a file', () => {
  const OPEN = [[FINANCE_FILE, openFinanceFile], [FIT_FILE, openFitFile], [SETTINGS_FILE, openSettingsFile]] as const;

  it('is marked on new files, and on those from before there were versions', async () => {
    const old = addOldFile();
    for (const [, open] of OPEN) await open(signIn());
    await settled();
    expect(old.appProperties).toEqual({ expenspot: 'v1', maxispot: 'finance', version: '1' });
    for (const { title } of [FIT_FILE, SETTINGS_FILE]) expect(google.named(title).appProperties.version).toBe('1');
  });

  it.each(OPEN)('keeps the app away from a newer file: %o', async ({ title }, open) => {
    await open(signIn());
    await new Promise((r) => setTimeout(r)); // the name and folder of the finance file
    const file = google.named(title);
    file.appProperties.version = '2';
    file.tabs.pop(); // not even a missing tab is added
    const before = structuredClone(file);
    google.requests.length = 0;
    await expect(open(signIn())).rejects.toMatchObject({ code: 'fileNewer' });
    vi.stubGlobal('localStorage', fakeStorage()); // another device
    await expect(open(signIn())).rejects.toMatchObject({ code: 'fileNewer' });
    expect(file).toEqual(before);
    expect(google.requests.filter((r) => !r.startsWith('GET'))).toEqual([]);
  });

  it('keeps weights waiting on the device until the app is new enough', async () => {
    const fit = (google?: Awaited<ReturnType<typeof openFitFile>>) =>
      createFitServices({ stores: google?.stores ?? openFitStores(localStore), profile: 'personal', demo: false, google, lastEmail: EMAIL });
    await fit(await openFitFile(signIn())).fitSync.sync();
    const file = google.named(FIT_FILE.title);
    file.appProperties.version = '2';
    await expect(openFitFile(signIn())).rejects.toMatchObject({ code: 'fileNewer' });
    await fit().health.save({ time: '2027-01-01T06:30:00.000Z', kg: 63.9 });
    expect(fitChangesWaiting(EMAIL)).toBe(true);
    file.appProperties.version = '1'; // as good as a newer app
    await fit(await openFitFile(signIn())).fitSync.sync();
    expect(google.rows(FIT_FILE.title, 'Weights')).toHaveLength(2);
  });
});

describe('the files', () => {
  it('do not need each other', async () => {
    const old = addOldFile();
    await openFitFile(signIn());
    google.requests.length = 0;
    google.fail = (r) => (r.includes(old.id) ? 500 : undefined);
    await openFitFile(signIn());
    expect(google.requests.some((r) => r.includes(old.id))).toBe(false);
    await expect(openFinanceFile(signIn())).rejects.toMatchObject({ code: 'googleApi' });
  });

  it('are found again on another device, whatever they are called', async () => {
    await openFitFile(signIn());
    google.named(FIT_FILE.title).name = 'Sport';
    vi.stubGlobal('localStorage', fakeStorage());
    await openFitFile(signIn());
    expect(google.files.map((f) => f.name).sort()).toEqual(['MyAppSpot', 'Sport']);
  });

  it('are made again after they were deleted', async () => {
    await openFitFile(signIn());
    google.files.splice(google.files.findIndex((f) => f.name === FIT_FILE.title), 1);
    await openFitFile(signIn());
    expect(google.named(FIT_FILE.title).parents).toEqual([folder().id]);
  });

  it('are each person’s own', async () => {
    await openFitFile(signIn());
    google.files.length = 0; // someone else's Drive
    await openFitFile(signIn('other@example.com'));
    expect(google.files.map((f) => f.name).sort()).toEqual(['MyAppSpot', FIT_FILE.title]);
  });
});

it('sends weights saved offline to FitSpot’s own file', async () => {
  const old = addOldFile();
  const fit = (google?: Awaited<ReturnType<typeof openFitFile>>) =>
    createFitServices({ stores: google?.stores ?? openFitStores(localStore), profile: 'personal', demo: false, google, lastEmail: EMAIL });
  await fit(await openFitFile(signIn())).fitSync.sync(); // now this device has a copy
  const offline = fit();
  expect(offline.fitOffline).toBe(true);
  await offline.health.save({ time: '2027-01-01T06:30:00.000Z', kg: 63.9 });
  expect(fitChangesWaiting(EMAIL)).toBe(true);
  await fit(await openFitFile(signIn())).fitSync.sync();
  expect(fitChangesWaiting(EMAIL)).toBe(false);
  expect(google.rows(FIT_FILE.title, 'Weights')).toHaveLength(4);
  expect(old.tabs.find((t) => t.title === 'Weights')!.rows).toHaveLength(3);
});
