import type { RecordStore } from '../application/ports';
import type { Schema } from '../domain/schema';

/** Where one kind of record is kept: its tab in the spreadsheet, and its name in this browser's storage. */
export interface StorePlace {
  readonly tab: string;
  readonly local: string;
}

export interface CheckedPlace<T> extends StorePlace {
  /** What a row in the tab must look like. */
  readonly schema: Schema<T>;
}

/** Opens a store in one of the places data can be: the spreadsheet, this browser, an exported file. */
export type OpenStore = <T extends { readonly id: string }>(place: CheckedPlace<T>) => RecordStore<T>;

export const tabsOf = (places: Record<string, StorePlace>): string[] => Object.values(places).map((p) => p.tab);
