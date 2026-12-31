import type { RecordStore } from '../application/ports';

/** Where one kind of record is kept: its tab in the spreadsheet, and its name in this browser's storage. */
export interface StorePlace {
  readonly tab: string;
  readonly local: string;
}

/** Opens a store in one of the places data can be: the spreadsheet, this browser, an exported file. */
export type OpenStore = <T extends { readonly id: string }>(place: StorePlace) => RecordStore<T>;

export const tabsOf = (places: Record<string, StorePlace>): string[] => Object.values(places).map((p) => p.tab);
