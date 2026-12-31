import { Card } from '@kit';
import { Link } from 'react-router';
import type { RankedEntry } from '../../../../domain/analytics';
import type { Category } from '../../../../domain/category';
import { categoryColor, categoryName } from '../common/colors';
import { eur } from '../common/format';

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
}) => (
  <Card title={title}>
    {entries.length === 0 ? (
      <span className="muted">Nothing yet.</span>
    ) : (
      <ol className="ranked">
        {entries.map((e, i) => (
          <li key={e.name} title={`${e.name}: ${eur(e.cents)} · ${e.count}×`}>
            <span className="ranked-pos" aria-hidden>{i + 1}</span>
            <span className="ranked-body">
              <span className="ranked-name">{hrefFor ? <Link to={hrefFor(e.name)}>{e.name}</Link> : e.name}</span>
              <span className="ranked-meta">
                <span>{e.count} {e.count === 1 ? 'time' : 'times'}</span>
                {e.categoryIds.slice(0, MAX_CATEGORIES).map((id) => (
                  <span key={id} className="with-swatch">
                    <span className="swatch" style={{ background: categoryColor(categories, id) }} aria-hidden />
                    {categoryName(categories, id)}
                  </span>
                ))}
                {e.categoryIds.length > MAX_CATEGORIES && <span>+{e.categoryIds.length - MAX_CATEGORIES}</span>}
              </span>
            </span>
            <span className="num ranked-amount">{eur(e.cents)}</span>
          </li>
        ))}
      </ol>
    )}
  </Card>
);
