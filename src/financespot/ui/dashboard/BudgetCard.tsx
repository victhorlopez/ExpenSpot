import { Banner, Button, Card, Icon, LimitList, Text } from '@kit';
import { Link } from 'react-router';
import { ALL_SPENDING_ID } from '../../domain/categoryAlerts';
import { budgetItem } from '../alerts/budgetItem';
import { useAsync } from '../../../shared/ui/common/useAsync';
import { useI18n } from '../i18n/useI18n';
import { useServices } from '../ServicesContext';

/** What is left to spend now: the budget for all spending, plus the categories close to or over theirs. */
export const BudgetCard = () => {
  const { alerts, expenses } = useServices();
  const i18n = useI18n();
  const { t, errorText } = i18n;
  const [state] = useAsync(async () => {
    const [status, categories] = await Promise.all([alerts.status(), expenses.categories()]);
    return { status, categories };
  }, [alerts, expenses]);

  if (state.status === 'error') return <Banner tone="error">{t.budgets.loadError(errorText(state.error))}</Banner>;
  if (!state.data?.status.length) return null;
  const { status, categories } = state.data;
  const total = status.filter((s) => s.alert.categoryId === ALL_SPENDING_ID);
  const urgent = status.filter((s) => s.alert.categoryId !== ALL_SPENDING_ID && s.level !== 'ok');
  const fine = status.length - total.length - urgent.length;
  const shown = [...total, ...urgent];
  return (
    <Card
      title={t.nav.budgets}
      actions={<Button asChild variant="text" size="sm"><Link to="/alerts">{t.dashboard.allBudgets} <Icon name="chevron-right" /></Link></Button>}
    >
      {shown.length > 0 && <LimitList items={shown.map((s) => budgetItem(s, categories, i18n))} />}
      {fine > 0 && (
        <Text muted small>
          {t.dashboard.budgetsOnTrack(fine, shown.length > 0)}
        </Text>
      )}
    </Card>
  );
};
