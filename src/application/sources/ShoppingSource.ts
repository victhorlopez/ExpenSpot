import type { Category } from '../../domain/category';
import { DEPOSIT_PRODUCT_ID } from '../../domain/productCategory';
import type { SpendItem } from '../../domain/spend';
import type { CategoryRepository, ReceiptLineRepository } from '../ports/out';
import type { SpendSource } from './SpendSource';

/** What was bought, line by line, from scanned tickets. */
export class ShoppingSource implements SpendSource {
  readonly id = 'shopping';
  readonly title = 'Shopping';
  readonly itemNoun = 'product';
  readonly hasIncome = false;
  readonly heldApart = { categoryId: DEPOSIT_PRODUCT_ID, label: 'Pfand outstanding' };

  constructor(
    private readonly lines: ReceiptLineRepository,
    private readonly productCategories: CategoryRepository,
  ) {}

  categories(): Promise<Category[]> {
    return this.productCategories.list();
  }

  async items(): Promise<SpendItem[]> {
    return (await this.lines.list()).map((l) => ({
      id: l.id,
      date: l.date,
      kind: 'spend',
      cents: l.amountCents,
      categoryId: l.productCategoryId,
      label: l.description,
      merchant: l.merchant,
    }));
  }
}
