import type { RecordStore } from '../../../shared/application/ports';
import type { CategoryRepository } from '../../application/ports/out';
import { DEFAULT_CATEGORIES, type Category, type CategoryKind } from '../../domain/category';

/**
 * Built-in categories plus, when a store is given, the user's own ones saved in
 * their profile. Custom categories come after the defaults so existing colours stay put.
 * A saved record with a built-in id holds the user's name and keywords for it.
 */
export class StaticCategoryRepository implements CategoryRepository {
  constructor(
    private readonly categories: readonly Category[] = DEFAULT_CATEGORIES,
    private readonly custom?: RecordStore<Category>,
  ) {}

  async list(): Promise<Category[]> {
    const own = this.custom ? (await this.custom.list()).map(normalize) : [];
    const saved = new Map(own.map((c) => [c.id, c]));
    const builtIn = this.categories.map((c) => {
      const mine = saved.get(c.id);
      return mine ? { ...c, name: mine.name, keywords: mine.keywords } : c;
    });
    return [...builtIn, ...own.filter((c) => !this.categories.some((b) => b.id === c.id))];
  }

  async save(category: Category): Promise<void> {
    if (!this.custom) throw new Error('Custom categories cannot be saved here');
    await this.custom.save(category);
  }

  async remove(id: string): Promise<void> {
    if (!this.custom) throw new Error('Custom categories cannot be removed here');
    await this.custom.remove(id);
  }
}

const KINDS: readonly unknown[] = ['spend', 'income', 'transfer'] satisfies CategoryKind[];

/** Sheets hand arrays back as JSON text and numbers as numbers; bring them back to shape. */
const normalize = (c: Category): Category => {
  const raw = c.keywords as unknown;
  const keywords =
    typeof raw === 'string' ? (raw.startsWith('[') ? (JSON.parse(raw) as string[]) : [raw]) : (raw as string[] | undefined) ?? [];
  return { id: String(c.id), name: String(c.name), keywords, ...(KINDS.includes(c.kind) && { kind: c.kind }) };
};
