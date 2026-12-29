import type { Category } from '../../domain/category';
import type { SpendItem } from '../../domain/spend';
import type { SourceInfo } from '../ports/in';

/**
 * Anything that can be shown on the dashboard. Add a new one (per card, per
 * account, per household member...) and register it in the container; the
 * dashboard page needs no changes.
 */
export interface SpendSource extends SourceInfo {
  categories(): Promise<Category[]>;
  items(): Promise<SpendItem[]>;
}
