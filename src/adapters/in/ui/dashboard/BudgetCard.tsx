import { Banner, Button, Card, Icon, LimitList, Text } from '@kit';
import { Link } from 'react-router';
import { ALL_SPENDING_ID } from '../../../../domain/categoryAlerts';
import { budgetItem } from '../alerts/budgetItem';
import { useAsync } from '../common/useAsync';
import { useServices } from '../ServicesContext';

/** What is left to spend now: the budget for all spending, plus the categories close to or over theirs. */
export const BudgetCard = () => {
  const { alerts, expenses } = useServices();
  const [state] = useAsync(async () => {
    const [status, categories] = await Promise.all([alerts.status(), expenses.categories()]);
    return { status, categories };
  }, [alerts, expenses]);

  if (state.status === 'error') return <Banner tone="error">Could not load budgets: {state.error.message}</Banner>;
  if (!state.data?.status.length) return null;
  const { status, categories } = state.data;
  const total = status.filter((s) => s.alert.categoryId === ALL_SPENDING_ID);
  const urgent = status.filter((s) => s.alert.categoryId !== ALL_SPENDING_ID && s.level !== 'ok');
  const fine = status.length - total.length - urgent.length;
  const shown = [...total, ...urgent];
  return (
    <Card
      title="Budgets"
      actions={<Button asChild variant="text" size="sm"><Link to="/alerts">All budgets <Icon name="chevron-right" /></Link></Button>}
    >
      {shown.length > 0 && <LimitList items={shown.map((s) => budgetItem(s, categories))} />}
      {fine > 0 && (
        <Text muted small>
          {fine} {shown.length > 0 && 'other '}budget{fine === 1 ? '' : 's'} on track.
        </Text>
      )}
    </Card>
  );
};
