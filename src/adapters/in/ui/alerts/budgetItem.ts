import type { LimitListItem, MeterTone } from '@kit';
import type { Category } from '../../../../domain/category';
import { ALL_SPENDING_ID, type AlertLevel, type AlertStatus } from '../../../../domain/categoryAlerts';
import { categoryIcon } from '../common/categoryIcons';
import { categoryColor, categoryName } from '../common/colors';
import { dayLabel, eur } from '../common/format';

const LEVEL_LABEL: Record<AlertLevel, string> = { ok: 'On track', warning: 'Close to limit', exceeded: 'Over limit' };
const LEVEL_TONE: Record<AlertLevel, MeterTone> = { ok: 'ok', warning: 'warning', exceeded: 'danger' };

/** Days of the period still to come, today included. */
const daysLeft = (to: string) =>
  Math.round((Date.parse(to) - Date.parse(new Date().toISOString().slice(0, 10))) / 86_400_000) + 1;

/** One budget as a row of a LimitList. */
export const budgetItem = (s: AlertStatus, categories: readonly Category[]): LimitListItem => {
  const { id, categoryId, limitCents, warnAt, period } = s.alert;
  const left = limitCents - s.spentCents;
  const days = daysLeft(s.to);
  const perDay = left > 0 && days > 1 ? ` · ${eur(Math.floor(left / days))} a day for ${days} days` : '';
  return {
    key: id,
    icon: categoryIcon(categoryId),
    color: categoryColor(categories, categoryId),
    title: categoryId === ALL_SPENDING_ID ? 'All spending' : categoryName(categories, categoryId),
    meta: `This ${period} · ${dayLabel(s.from)} – ${dayLabel(s.to)}`,
    tone: LEVEL_TONE[s.level],
    status: LEVEL_LABEL[s.level],
    fraction: s.fraction,
    mark: { fraction: warnAt, label: `Warns at ${Math.round(warnAt * 100)}%` },
    used: eur(s.spentCents),
    limit: eur(limitCents),
    usage: `${Math.round(s.fraction * 100)}% used`,
    remaining: left >= 0 ? `${eur(left)} left${perDay}` : `${eur(-left)} over`,
  };
};
