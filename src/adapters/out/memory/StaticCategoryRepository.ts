import type { CategoryRepository, RecordStore } from '../../../application/ports/out';
import { DEFAULT_CATEGORIES, type Category } from '../../../domain/category';

/**
 * Built-in categories plus, when a store is given, the user's own ones saved in
 * their profile. Custom categories come after the defaults so existing colours stay put.
 */
export class StaticCategoryRepository implements CategoryRepository {
  constructor(
    private readonly categories: readonly Category[] = DEFAULT_CATEGORIES,
    private readonly custom?: RecordStore<Category>,
  ) {}

  async list(): Promise<Category[]> {
    const own = this.custom ? (await this.custom.list()).map(normalize) : [];
    return [...this.categories, ...own];
  }

  async add(category: Category): Promise<void> {
    if (!this.custom) throw new Error('Custom categories cannot be saved here');
    await this.custom.save(category);
  }
}

/** Sheets hand arrays back as JSON text and numbers as numbers; bring them back to shape. */
const normalize = (c: Category): Category => {
  const raw = c.keywords as unknown;
  const keywords =
    typeof raw === 'string' ? (raw.startsWith('[') ? (JSON.parse(raw) as string[]) : [raw]) : (raw as string[] | undefined) ?? [];
  return { id: String(c.id), name: String(c.name), keywords };
};
