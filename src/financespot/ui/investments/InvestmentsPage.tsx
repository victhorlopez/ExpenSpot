import { Card, PageTitle, Text } from '@kit';
import { useI18n } from '../i18n/useI18n';

/** Placeholder: what this page shows is still to be decided. */
export const InvestmentsPage = () => {
  const { t } = useI18n();
  return (
    <div className="page">
      <PageTitle>{t.nav.investments}</PageTitle>
      <Card><Text muted>{t.investments.tbd}</Text></Card>
    </div>
  );
};
