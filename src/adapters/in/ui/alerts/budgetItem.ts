import type { LimitListItem, MeterTone } from '@kit';
import type { Category } from '../../../../domain/category';
import { ALL_SPENDING_ID, type AlertLevel, type AlertStatus } from '../../../../domain/categoryAlerts';
import { categoryIcon } from '../common/categoryIcons';
import { categoryColor } from '../common/colors';
import type { I18n } from '../i18n/i18n';

const LEVEL_TONE: Record<AlertLevel, MeterTone> = { ok: 'ok', warning: 'warning', exceeded: 'danger' };

/** Days of the period still to come, today included. */
const daysLeft = (to: string) =>
  Math.round((Date.parse(to) - Date.parse(new Date().toISOString().slice(0, 10))) / 86_400_000) + 1;

/** One budget as a row of a LimitList. */
export const budgetItem = (
  s: AlertStatus,
  categories: readonly Category[],
  { t, eur, dayLabel, categoryName }: I18n,
): LimitListItem => {
  const { id, categoryId, limitCents, warnAt, period } = s.alert;
  const left = limitCents - s.spentCents;
  const days = daysLeft(s.to);
  const perDay = left > 0 && days > 1 ? ` · ${t.budgets.perDay(eur(Math.floor(left / days)), days)}` : '';
  return {
    key: id,
    icon: categoryIcon(categoryId),
    color: categoryColor(categories, categoryId),
    title: categoryId === ALL_SPENDING_ID ? t.budgets.allSpending : categoryName(categories, categoryId),
    meta: `${t.budgets.current[period]} · ${dayLabel(s.from)} – ${dayLabel(s.to)}`,
    tone: LEVEL_TONE[s.level],
    status: t.budgets.level[s.level],
    fraction: s.fraction,
    mark: { fraction: warnAt, label: t.budgets.warnsAt(Math.round(warnAt * 100)) },
    used: eur(s.spentCents),
    limit: t.budgets.ofLimit(eur(limitCents)),
    usage: t.budgets.used(Math.round(s.fraction * 100)),
    remaining: left >= 0 ? `${t.budgets.left(eur(left))}${perDay}` : t.budgets.over(eur(-left)),
  };
};
