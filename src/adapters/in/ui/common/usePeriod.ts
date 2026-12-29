import { useSearchParams } from 'react-router';
import { isMonthKey, monthOf, period, type Period } from '../../../../domain/period';

export const currentMonth = () => monthOf(new Date().toISOString());

/** The selected period lives in the URL (?from=2026-01&to=2026-03) so views can be bookmarked and shared. */
export const usePeriod = (): [Period, (p: Period) => void] => {
  const [params, setParams] = useSearchParams();
  const from = params.get('from') ?? '';
  const to = params.get('to') ?? from;
  const p = isMonthKey(from) && isMonthKey(to) ? period(from, to) : period(currentMonth());
  const set = (next: Period) =>
    setParams((prev) => {
      const q = new URLSearchParams(prev);
      q.set('from', next.from);
      if (next.to === next.from) q.delete('to');
      else q.set('to', next.to);
      return q;
    });
  return [p, set];
};

/** Query string carrying the current period to another page. */
export const periodQuery = (p: Period, extra: Record<string, string> = {}) => {
  const q = new URLSearchParams({ from: p.from, ...(p.to !== p.from ? { to: p.to } : {}), ...extra });
  return `?${q}`;
};
