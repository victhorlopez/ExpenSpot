import type { SwitcherApp } from '@kit';

/** The apps inside MaxiSpot. ExpenSpot came first, so its pages have no prefix. */
export interface SpotApp extends SwitcherApp {
  readonly id: 'expenses' | 'fit';
  readonly path: string;
}

export const APPS: readonly SpotApp[] = [
  { id: 'expenses', name: 'ExpenSpot', mark: '€', path: '/' },
  { id: 'fit', name: 'FitSpot', mark: 'F', path: '/fit' },
];

/** The app a page belongs to. */
export const appOf = (pathname: string): SpotApp =>
  APPS.find((a) => a.path !== '/' && (pathname === a.path || pathname.startsWith(`${a.path}/`))) ?? APPS[0];

const LAST_KEY = 'expenspot:last-app';

export const rememberApp = (app: SpotApp): void => localStorage.setItem(LAST_KEY, app.id);

/** The address to open for the last app used, or undefined when the current one already names a page. */
export const lastAppHash = (hash: string, lastId: string | null): string | undefined => {
  if (!['', '#', '#/'].includes(hash)) return undefined;
  const app = APPS.find((a) => a.id === lastId);
  return app && app.path !== '/' ? `#${app.path}` : undefined;
};

/** Call before the app starts. */
export const openLastApp = (): void => {
  const hash = lastAppHash(location.hash, localStorage.getItem(LAST_KEY));
  if (hash) history.replaceState(null, '', `${location.pathname}${location.search}${hash}`);
};
