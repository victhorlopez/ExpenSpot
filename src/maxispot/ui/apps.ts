import type { SwitcherApp } from '@kit';

/** The apps inside MaxiSpot; "/" is the landing page that lists them. FinanceSpot came first, so its pages have no prefix. */
export interface SpotApp extends SwitcherApp {
  readonly id: 'expenses' | 'fit';
  /** The page it opens on. */
  readonly path: string;
}

const EXPENSES: SpotApp = { id: 'expenses', name: 'FinanceSpot', mark: '€', path: '/overview' };
const FIT: SpotApp = { id: 'fit', name: 'FitSpot', mark: 'F', path: '/fit' };

export const APPS: readonly SpotApp[] = [EXPENSES, FIT];

/** The app a page belongs to. */
export const appOf = (pathname: string): SpotApp => (pathname === '/fit' || pathname.startsWith('/fit/') ? FIT : EXPENSES);
