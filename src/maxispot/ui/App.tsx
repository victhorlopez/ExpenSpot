import { AppLauncher, AppShell, AppSwitcher, Banner, Button, Select } from '@kit';
import type { ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import { BankSyncProvider } from '../../financespot/ui/banksync/BankSync';
import { ExpenseActions, ExpenseNav, expenseRoutes, useFinishApprovalText } from '../../financespot/ui/ExpenseApp';
import { FitNav, fitRoutes, useFitOfflineText } from '../../fitspot/ui/FitApp';
import { useFitSync } from '../../fitspot/ui/useFitSync';
import { LANGUAGES, type Language } from '../../shared/ui/i18n/i18n';
import { useLanguage } from '../../shared/ui/i18n/LanguageContext';
import { useI18n } from '../../shared/ui/i18n/useI18n';
import type { GoogleAccount } from '../bootstrap/useGoogleAccount';
import { AccountButton } from './AccountButton';
import { appOf, APPS } from './apps';

interface Props {
  account: GoogleAccount;
  /** True when showing sample data. */
  demo: boolean;
  sheetUrl?: string;
}

/** The account and the language: the same in every app and on the landing page. */
const AccountActions = ({ account, sheetUrl }: Omit<Props, 'demo'>) => {
  const { t } = useI18n();
  const { language, setLanguage } = useLanguage();
  return (
    <>
      <AccountButton account={account} sheetUrl={sheetUrl} />
      <Select size="sm" aria-label={t.shell.language} value={language} onChange={(v) => setLanguage(v as Language)} options={LANGUAGES} />
    </>
  );
};

const DemoBanner = ({ account, demo }: Omit<Props, 'sheetUrl'>) => {
  const { t } = useI18n();
  const app = appOf(useLocation().pathname);
  const offlineText = useFitOfflineText();
  const finishApproval = useFinishApprovalText();
  const { state, signIn } = account;
  // FitSpot goes on with the user's own data when there is no connection.
  const own = app.id === 'fit' ? offlineText : undefined;
  if (!demo && !own) return null;
  if (own && state.status === 'connecting') return null;
  return (
    <Banner>
      <span>
        {own ?? <><strong>{t.account.demoTitle}</strong> {finishApproval ?? t.account.demoText}</>}
      </span>
      {state.status === 'signed-out' && (
        <Button variant="outlined" size="sm" onClick={signIn}>{t.account.signIn}</Button>
      )}
    </Banner>
  );
};

const Shell = ({ account, sheetUrl, children }: Omit<Props, 'demo'> & { children: ReactNode }) => {
  const { t } = useI18n();
  const app = appOf(useLocation().pathname);
  const navigate = useNavigate();
  return (
    <AppShell
      brand={
        <AppSwitcher
          suite="MaxiSpot"
          label={t.shell.otherApps}
          apps={APPS}
          current={app.id}
          onChoose={(chosen) => navigate(chosen.path)}
        />
      }
      nav={app.id === 'fit' ? <FitNav /> : <ExpenseNav />}
      footer={<>{app.id === 'expenses' && <ExpenseActions />}<AccountActions account={account} sheetUrl={sheetUrl} /></>}
      menuLabels={{ open: t.shell.openMenu, close: t.shell.closeMenu }}
    >
      {children}
    </AppShell>
  );
};

/** The landing page at "/", or a page of one of the apps in its frame. */
const Pages = ({ account, demo, sheetUrl }: Props) => {
  const landing = useLocation().pathname === '/';
  const navigate = useNavigate();
  useFitSync();
  if (landing)
    return (
      <AppLauncher
        suite="MaxiSpot"
        apps={APPS}
        onChoose={(chosen) => navigate(chosen.path)}
        footer={<AccountActions account={account} sheetUrl={sheetUrl} />}
      />
    );
  return (
    <Shell account={account} sheetUrl={sheetUrl}>
      <div className="page">
        <DemoBanner account={account} demo={demo} />
        <Routes>
          {fitRoutes}
          {expenseRoutes}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </Shell>
  );
};

export const App = (props: Props) => (
  <HashRouter>
    <BankSyncProvider>
      <Pages {...props} />
    </BankSyncProvider>
  </HashRouter>
);
