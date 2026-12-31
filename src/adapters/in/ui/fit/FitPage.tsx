import { EmptyState, PageTitle } from '@kit';
import { useI18n } from '../i18n/I18nContext';

/** FitSpot's start page, until its first feature is there. */
export const FitPage = () => {
  const { t } = useI18n();
  return (
    <>
      <PageTitle>{t.fit.overview}</PageTitle>
      <EmptyState title={t.fit.soonTitle}>{t.fit.soonText}</EmptyState>
    </>
  );
};
