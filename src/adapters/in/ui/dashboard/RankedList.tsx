import { Card, ItemList, Swatch, Text } from '@kit';
import { Link } from 'react-router';
import type { RankedEntry } from '../../../../domain/analytics';
import { UNCATEGORIZED_ID, type Category } from '../../../../domain/category';
import { categoryIcon } from '../common/categoryIcons';
import { categoryColor } from '../common/colors';
import { useI18n } from '../i18n/I18nContext';

/** A store can span many categories; the rest are summed up as "+N". */
const MAX_CATEGORIES = 3;

export const RankedList = ({
  title,
  entries,
  categories,
  hrefFor,
}: {
  title: string;
  entries: readonly RankedEntry[];
  categories: readonly Category[];
  /** Where a click on an entry leads; without it the entries are plain text. */
  hrefFor?: (name: string) => string;
}) => {
  const { t, eur, categoryName, storedText } = useI18n();
  return (
    <Card title={title}>
      {entries.length === 0 ? (
        <Text muted>{t.dashboard.nothingYet}</Text>
      ) : (
        <ItemList
          items={entries.map((e) => {
            const name = storedText(e.name);
            const main = e.categoryIds[0] ?? UNCATEGORIZED_ID;
            return {
              key: e.name,
              icon: categoryIcon(main),
              color: categoryColor(categories, main),
              title: hrefFor ? <Link to={hrefFor(e.name)}>{name}</Link> : name,
              meta: (
                <>
                  <span>{t.dashboard.times(e.count)}</span>
                  {e.categoryIds.slice(0, MAX_CATEGORIES).map((id) => (
                    <Swatch key={id} color={categoryColor(categories, id)}>{categoryName(categories, id)}</Swatch>
                  ))}
                  {e.categoryIds.length > MAX_CATEGORIES && <span>+{e.categoryIds.length - MAX_CATEGORIES}</span>}
                </>
              ),
              value: eur(e.cents),
              tooltip: `${name}: ${eur(e.cents)} · ${e.count}×`,
            };
          })}
        />
      )}
    </Card>
  );
};
