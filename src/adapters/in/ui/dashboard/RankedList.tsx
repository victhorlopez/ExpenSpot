import { Card } from '@kit';
import type { RankedEntry } from '../../../../domain/analytics';
import { eur } from '../common/format';

export const RankedList = ({ title, entries }: { title: string; entries: readonly RankedEntry[] }) => (
  <Card title={title}>
    {entries.length === 0 ? (
      <span className="muted">Nothing yet.</span>
    ) : (
      <ol className="ranked">
        {entries.map((e, i) => (
          <li key={e.name} title={`${e.name}: ${eur(e.cents)} · ${e.count}×`}>
            <span className="ranked-pos" aria-hidden>{i + 1}</span>
            <span className="ranked-body">
              <span className="ranked-name">{e.name}</span>
              <span className="ranked-meta">{e.count} {e.count === 1 ? 'time' : 'times'}</span>
            </span>
            <span className="num ranked-amount">{eur(e.cents)}</span>
          </li>
        ))}
      </ol>
    )}
  </Card>
);
