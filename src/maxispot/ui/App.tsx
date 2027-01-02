import { AppLauncher, AppShell, AppSwitcher, Banner, Button, Select, Text } from '@kit';
import type { ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import type { ExpenseServices } from '../../financespot/bootstrap/createExpenseServices';
import { BankSyncProvider } from '../../financespot/ui/banksync/BankSync';
import { ExpenseActions, ExpenseNav, expenseRoutes, useFinishApprovalText } from '../../financespot/ui/ExpenseApp';
import { ExpenseServicesProvider } from '../../financespot/ui/ServicesContext';
import { FitNav, fitRoutes, useFitOfflineText } from '../../fitspot/ui/FitApp';
import { FitServicesProvider } from '../../fitspot/ui/ServicesContext';
import { useFitSync } from '../../fitspot/ui/useFitSync';
import { NewerFileError, SessionExpiredError } from '../../shared/adapters/google/SheetsClient';
import { LANGUAGES, type Language } from '../../shared/ui/i18n/i18n';
import { useI18n } from '../../shared/ui/i18n/useI18n';
import { openSettingsFile } from '../bootstrap/files';
import { useExpenseApp, useFitApp, type OpenApp, type SheetFileStores } from '../bootstrap/useApps';
import { oncePerSession, useAppFile } from '../bootstrap/useAppFile';
import { useGoogleAccount, type GoogleAccount } from '../bootstrap/useGoogleAccount';
import { useSettings, type Settings } from '../bootstrap/useSettings';
import { appOf, HOME_PATH, SETTINGS_PATH, type SpotApp } from '../domain/apps';
import { AccountButton } from './AccountButton';
import { RowProblems } from './RowProblems';
import { SettingsPage } from './SettingsPage';

const openSettings = oncePerSession(openSettingsFile);

/** What the frame around every page needs. */
interface Frame {
  account: GoogleAccount;
  settings: Settings;
  apps: readonly SpotApp[];
}

/** The account and the language: the same in every app and on the landing page. */
const AccountActions = ({ account, settings, sheetUrl }: Omit<Frame, 'apps'> & { sheetUrl?: string }) => {
  const { t, language } = useI18n();
  return (
    <>
      <AccountButton account={account} sheetUrl={sheetUrl} />
      <Select size="sm" aria-label={t.shell.language} value={language} onChange={(v) => settings.chooseLanguage(v as Language)} options={LANGUAGES} />
    </>
  );
};

/** Says that these are not the user's data, or that their data could not be opened. */
const AppBanner = ({ account, app, own, demoText }: { account: GoogleAccount; app: OpenApp<unknown>; own?: string; demoText?: string }) => {
  const { t, errorText } = useI18n();
  const { state, signIn } = account;
  if (state.status === 'connecting') return null;
  if (app.error)
    return (
      <Banner tone="error">
        <span><strong>{t.shell.openFailed}</strong> {errorText(app.error)}</span>
        {app.error instanceof SessionExpiredError ? (
          <Button variant="outlined" size="sm" onClick={signIn}>{t.account.signIn}</Button>
        ) : app.error instanceof NewerFileError ? (
          <Button variant="outlined" size="sm" onClick={() => location.reload()}>{t.shell.reload}</Button>
        ) : (
          <Button variant="outlined" size="sm" onClick={app.retry}>{t.shell.tryAgain}</Button>
        )}
      </Banner>
    );
  // While signed in, the device's copy is only in use until the spreadsheet is open.
  if (state.status === 'signed-in' || !(app.demo || own)) return null;
  return (
    <Banner>
      <span>{own ?? <><strong>{t.account.demoTitle}</strong> {demoText ?? t.account.demoText}</>}</span>
      {state.status === 'signed-out' && <Button variant="outlined" size="sm" onClick={signIn}>{t.account.signIn}</Button>}
    </Banner>
  );
};

/** The menu around an app's pages. */
const Shell = ({ frame, current, nav, actions, sheetUrl, children }: { frame: Frame; current: SpotApp; nav: ReactNode; actions?: ReactNode; sheetUrl?: string; children: ReactNode }) => {
  const { t } = useI18n();
  const navigate = useNavigate();
  return (
    <AppShell
      brand={
        <AppSwitcher
          suite="MyAppSpot"
          label={t.shell.otherApps}
          apps={frame.apps}
          current={current.id}
          onChoose={(chosen) => navigate(chosen.path)}
        />
      }
      nav={nav}
      footer={<>{actions}<AccountActions {...frame} sheetUrl={sheetUrl} /></>}
      menuLabels={{ open: t.shell.openMenu, close: t.shell.closeMenu }}
    >
      <div className="page">{children}</div>
    </AppShell>
  );
};

interface AppPagesProps<S> {
  frame: Frame;
  current: SpotApp;
  app: OpenApp<S>;
}

/** An app whose data is not there yet, or could not be opened. */
const Opening = ({ frame, current, app, nav }: AppPagesProps<unknown> & { nav: ReactNode }) => {
  const { t } = useI18n();
  return (
    <Shell frame={frame} current={current} nav={nav}>
      {app.error ? <AppBanner account={frame.account} app={app} /> : <Text as="p" muted role="status">{t.common.loading}</Text>}
    </Shell>
  );
};

const toHome = <Route path="*" element={<Navigate to={HOME_PATH} replace />} />;

const ExpensePages = ({ frame, current, app }: AppPagesProps<ExpenseServices>) => {
  const finishApproval = useFinishApprovalText();
  if (!app.services) return <Opening frame={frame} current={current} app={app} nav={<ExpenseNav />} />;
  return (
    <ExpenseServicesProvider services={app.services}>
      <BankSyncProvider key={app.dataKey}>
        <Shell frame={frame} current={current} nav={<ExpenseNav />} actions={<ExpenseActions />} sheetUrl={app.sheetUrl}>
          <AppBanner account={frame.account} app={app} demoText={finishApproval} />
          <RowProblems problems={app.problems()} sheetUrl={app.sheetUrl} />
          <Routes>{expenseRoutes}{toHome}</Routes>
        </Shell>
      </BankSyncProvider>
    </ExpenseServicesProvider>
  );
};

const FitPages = ({ frame, current, app }: AppPagesProps<unknown>) => {
  const offline = useFitOfflineText();
  return (
    <Shell key={app.dataKey} frame={frame} current={current} nav={<FitNav />} sheetUrl={app.sheetUrl}>
      <AppBanner account={frame.account} app={app} own={offline} />
      <RowProblems problems={app.problems()} sheetUrl={app.sheetUrl} />
      <Routes>{fitRoutes}{toHome}</Routes>
    </Shell>
  );
};

/** Sends what was saved without a connection, whichever app is open. */
const FitSync = () => {
  useFitSync();
  return null;
};

/** MyAppSpot's own pages, or the pages of the app the address belongs to. */
export const App = ({ sampleData, sheetFile }: { sampleData: boolean; sheetFile?: SheetFileStores }) => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { t } = useI18n();
  const account = useGoogleAccount();
  const settingsFile = useAppFile(openSettings, account.session, true);
  const settings = useSettings(account.lastEmail, settingsFile.file?.stores);
  const { apps } = settings;

  const app = appOf(pathname);
  const current = app && apps?.includes(app) ? app : undefined;
  const options = { account, sampleData, sheetFile };
  const expense = useExpenseApp({ ...options, wanted: current?.id === 'expenses' });
  const fit = useFitApp({ ...options, wanted: current?.id === 'fit' });

  if (!apps) return null;
  const frame: Frame = { account, settings, apps };
  const page = () => {
    if (pathname === SETTINGS_PATH)
      return <SettingsPage settings={settings} problems={settingsFile.file?.problems() ?? []} sheetUrl={settingsFile.file?.sheetUrl} error={settingsFile.error} onRetry={settingsFile.retry} />;
    if (pathname === HOME_PATH)
      return (
        <AppLauncher
          suite="MyAppSpot"
          apps={apps}
          onChoose={(chosen) => navigate(chosen.path)}
          footer={
            <>
              <AccountActions account={account} settings={settings} />
              <Button variant="text" size="sm" onClick={() => navigate(SETTINGS_PATH)}>{t.shell.settings}</Button>
            </>
          }
        />
      );
    if (!current) return <Navigate to={HOME_PATH} replace />; // an app that is turned off
    if (current.id === 'expenses') return <ExpensePages frame={frame} current={current} app={expense} />;
    return fit.services ? <FitPages frame={frame} current={current} app={fit} /> : <Opening frame={frame} current={current} app={fit} nav={<FitNav />} />;
  };
  if (!fit.services) return page();
  return (
    <FitServicesProvider services={fit.services}>
      <FitSync />
      {page()}
    </FitServicesProvider>
  );
};
