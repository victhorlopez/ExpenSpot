import { Button, Card, Checkbox, Select, SuitePage, Text } from '@kit';
import { useNavigate } from 'react-router';
import { NewerFileError } from '../../shared/adapters/google/SheetsClient';
import type { RowProblem } from '../../shared/adapters/google/SheetsRecordStore';
import { LANGUAGES, type Language } from '../../shared/ui/i18n/i18n';
import { useI18n } from '../../shared/ui/i18n/useI18n';
import type { Settings } from '../bootstrap/useSettings';
import { APPS, HOME_PATH } from '../domain/apps';
import { RowProblems } from './RowProblems';

/** The language and which apps are on, for every app and device. */
export const SettingsPage = ({ settings, problems, sheetUrl, error, onRetry }: { settings: Settings; problems: readonly RowProblem[]; sheetUrl?: string; error?: Error; onRetry: () => void }) => {
  const { t, language, errorText } = useI18n();
  const newer = error instanceof NewerFileError;
  const navigate = useNavigate();
  const on = settings.apps ?? APPS;
  return (
    <SuitePage title={t.shell.settings} back={{ label: t.shell.back, onClick: () => navigate(HOME_PATH) }}>
      <RowProblems problems={problems} />
      <Card title={t.shell.apps}>
        {APPS.map((app) => {
          const isOn = on.includes(app);
          return (
            <Checkbox key={app.id} label={app.name} checked={isOn} disabled={isOn && on.length === 1} onChange={(v) => settings.turnApp(app.id, v)} />
          );
        })}
        <Text as="p" muted small>{t.shell.appsHelp} {on.length === 1 && t.shell.oneApp}</Text>
      </Card>
      <Card title={t.shell.language}>
        <Select aria-label={t.shell.language} value={language} onChange={(v) => settings.chooseLanguage(v as Language)} options={LANGUAGES} />
      </Card>
      {error ? (
        <div className="row">
          <Text muted small>{t.shell.settingsFailed} {newer && errorText(error)}</Text>
          <Button variant="text" size="sm" onClick={newer ? () => location.reload() : onRetry}>{newer ? t.shell.reload : t.shell.tryAgain}</Button>
        </div>
      ) : (
        settings.waiting && <Text as="p" muted small>{t.shell.settingsWaiting}</Text>
      )}
      {sheetUrl && (
        <div className="row">
          <Button asChild variant="text" size="sm">
            <a href={sheetUrl} target="_blank" rel="noreferrer">{t.account.openSheet}</a>
          </Button>
        </div>
      )}
    </SuitePage>
  );
};
