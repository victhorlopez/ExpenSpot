import { Banner, Button } from '@kit';
import { useI18n } from '../i18n/I18nContext';
import { useServices } from '../ServicesContext';

/** Says when there are changes on this device that are not in the spreadsheet yet. */
export const WaitingBanner = ({ onSent }: { onSent: () => void }) => {
  const { fitSync, fitOffline } = useServices();
  const { t } = useI18n();
  const waiting = fitSync.waiting();
  if (!waiting) return null;
  return (
    <Banner tone="warning">
      <span>{t.fit.waiting(waiting)}</span>
      {!fitOffline && <Button variant="outlined" size="sm" onClick={() => void fitSync.sync().then(onSent)}>{t.fit.send}</Button>}
    </Banner>
  );
};
