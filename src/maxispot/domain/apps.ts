export type AppId = 'expenses' | 'fit';

/** The apps inside MyAppSpot; "/" is the landing page that lists them. FinanceSpot came first, so its pages have no prefix. */
export interface SpotApp {
  readonly id: AppId;
  readonly name: string;
  /** One character, shown in a circle. */
  readonly mark: string;
  /** The page it opens on. */
  readonly path: string;
}

const EXPENSES: SpotApp = { id: 'expenses', name: 'FinanceSpot', mark: '€', path: '/overview' };
const FIT: SpotApp = { id: 'fit', name: 'FitSpot', mark: 'F', path: '/fit' };

export const APPS: readonly SpotApp[] = [EXPENSES, FIT];

export const HOME_PATH = '/';
export const SETTINGS_PATH = '/settings';

/** The app a page belongs to; undefined for MyAppSpot's own pages. */
export const appOf = (pathname: string): SpotApp | undefined => {
  if (pathname === HOME_PATH || pathname === SETTINGS_PATH) return undefined;
  return pathname === '/fit' || pathname.startsWith('/fit/') ? FIT : EXPENSES;
};
