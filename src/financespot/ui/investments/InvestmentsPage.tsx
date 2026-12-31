import { Banner, Button, Card, PageTitle, Text } from '@kit';
import { useAsync } from '../../../shared/ui/common/useAsync';
import { useI18n } from '../i18n/useI18n';
import { useServices } from '../ServicesContext';
import { Projections } from './Projections';

/** Where the monthly savings could lead. The portfolio is only announced for now. */
export const InvestmentsPage = () => {
  const { investments } = useServices();
  const { t, eur, errorText, periodLabel } = useI18n();
  const [state, retry] = useAsync(() => investments.outlook(), [investments]);
  const outlook = state.data;
  const savings = outlook?.savings;

  return (
    <div className="page">
      <PageTitle>{t.nav.investments}</PageTitle>
      {state.status === 'error' && (
        <Banner tone="error">
          {t.dashboard.loadError(errorText(state.error))}
          <Button variant="text" size="sm" onClick={retry}>{t.dashboard.retry}</Button>
        </Banner>
      )}
      {!outlook && state.status === 'loading' && <Card><Text muted>{t.common.loading}</Text></Card>}
      {outlook && savings && savings.cents > 0 && <Projections outlook={outlook} savings={savings} />}
      {outlook && !(savings && savings.cents > 0) && (
        <Card title={t.investments.projections}>
          <Text muted>
            {savings ? t.investments.nothingSaved(eur(savings.cents), periodLabel(savings.period)) : t.investments.noMonths}
          </Text>
        </Card>
      )}
      <Card title={t.investments.portfolio}><Text muted>{t.investments.portfolioSoon}</Text></Card>
    </div>
  );
};
