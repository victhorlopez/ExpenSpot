/**
 * The one shape every dashboard is computed from. Bank transactions, manual
 * expenses and receipt lines are all mapped to SpendItems by a source, so the
 * analytics never knows where the data came from.
 */
export interface SpendItem {
  readonly id: string;
  /** ISO date, YYYY-MM-DD */
  readonly date: string;
  readonly kind: 'spend' | 'income';
  /** Always positive for normal spend/income; negative for refunds, discounts, deposit returns. */
  readonly cents: number;
  readonly categoryId: string;
  /** What was bought or paid ("Milch 1L", "NETFLIX"). */
  readonly label: string;
  readonly merchant?: string;
}

/** Labels that only differ in case or outer spaces are the same item. */
export const labelKey = (label: string) => label.trim().toLowerCase();
