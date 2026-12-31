import { AppShell, AppSwitcher, Banner, Button, Icon, NavItem, Select } from '@kit';
import { useEffect, type ReactNode } from 'react';
import { HashRouter, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router';
import type { GoogleAccount } from '../../../bootstrap/useGoogleAccount';
import { AlertsPage } from './alerts/AlertsPage';
import { AccountsPage } from './accounts/AccountsPage';
import { AccountButton } from './account/AccountButton';
import { appOf, APPS, rememberApp } from './apps';
import { hasApprovalReturn } from './banksync/approvalReturn';
import { BankSyncProvider, useBankSync } from './banksync/BankSync';
import { DashboardPage } from './dashboard/DashboardPage';
import { HealthPage } from './fit/HealthPage';
import { RoutinePage } from './fit/RoutinePage';
import { TrainingPage } from './fit/TrainingPage';
import { useFitSync } from './fit/useFitSync';
import { WorkoutPage } from './fit/WorkoutPage';
import { LANGUAGES, type Language } from './i18n/i18n';
import { useI18n } from './i18n/I18nContext';
import { RulesPage } from './rules/RulesPage';
import { ReceiptsPage } from './shopping/ReceiptsPage';
import { ScanPage } from './shopping/ScanPage';
import { useServices } from './ServicesContext';
import { CategoriesPage } from './transactions/CategoriesPage';
import { TransactionsPage } from './transactions/TransactionsPage';

/** Keeps the selected period when switching pages. */
const useKeepPeriod = () => {
  const { search } = useLocation();
  const q = new URLSearchParams(search);
  const keep = new URLSearchParams();
  for (const k of ['from', 'to']) if (q.get(k)) keep.set(k, q.get(k)!);
  const s = keep.toString();
  return (path: string) => (s ? `${path}?${s}` : path);
};

type Props = { account: GoogleAccount };

const ExpenseNav = () => {
  const to = useKeepPeriod();
  const { t } = useI18n();
  return (
    <>
      <NavItem icon="chart-pie"><NavLink to={to('/')} end>{t.nav.overview}</NavLink></NavItem>
      <NavItem icon="transfer"><NavLink to={to('/transactions')}>{t.nav.transactions}</NavLink></NavItem>
      <NavItem icon="wallet"><NavLink to="/accounts">{t.nav.accounts}</NavLink></NavItem>
      <NavItem icon="wand"><NavLink to="/rules">{t.nav.rules}</NavLink></NavItem>
      <NavItem icon="tag"><NavLink to="/categories">{t.nav.categories}</NavLink></NavItem>
      <NavItem icon="bell"><NavLink to="/alerts">{t.nav.budgets}</NavLink></NavItem>
      <NavItem icon="basket"><NavLink to={to('/shopping')} end>{t.nav.shopping}</NavLink></NavItem>
      <NavItem icon="receipt"><NavLink to={to('/shopping/receipts')}>{t.nav.receipts}</NavLink></NavItem>
    </>
  );
};

const FitNav = () => {
  const { t } = useI18n();
  return (
    <>
      <NavItem icon="calendar"><NavLink to="/fit/training">{t.fit.training}</NavLink></NavItem>
      <NavItem icon="dumbbell"><NavLink to="/fit/routine">{t.fit.routine}</NavLink></NavItem>
      <NavItem icon="heart"><NavLink to="/fit/health">{t.health.title}</NavLink></NavItem>
    </>
  );
};

const AppActions = ({ account }: Props) => {
  const app = appOf(useLocation().pathname);
  const { sheetUrl } = useServices();
  const bankSync = useBankSync();
  const { t, language, setLanguage } = useI18n();
  return (
    <>
      {app.id === 'expenses' && bankSync.available && (
        <Button variant="tonal" onClick={bankSync.open}><Icon name="refresh" /> {t.common.pullTransactions}</Button>
      )}
      <AccountButton account={account} sheetUrl={sheetUrl} />
      <Select size="sm" aria-label={t.shell.language} value={language} onChange={(v) => setLanguage(v as Language)} options={LANGUAGES} />
    </>
  );
};

const DemoBanner = ({ account }: Props) => {
  const { demo, fitOffline } = useServices();
  const { t } = useI18n();
  const app = appOf(useLocation().pathname);
  const { state, signIn } = account;
  // FitSpot goes on with the user's own data when there is no connection.
  const own = app.id === 'fit' && fitOffline;
  if (!demo && !own) return null;
  if (own && state.status === 'connecting') return null;
  return (
    <Banner>
      <span>
        {own ? t.fit.offline : <><strong>{t.account.demoTitle}</strong> {hasApprovalReturn() ? t.bank.signInToFinish : t.account.demoText}</>}
      </span>
      {state.status === 'signed-out' && (
        <Button variant="outlined" size="sm" onClick={signIn}>{t.account.signIn}</Button>
      )}
    </Banner>
  );
};

const Shell = ({ account, children }: Props & { children: ReactNode }) => {
  const { t } = useI18n();
  const app = appOf(useLocation().pathname);
  const navigate = useNavigate();
  useEffect(() => rememberApp(app), [app]);
  useFitSync();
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
      footer={<AppActions account={account} />}
      menuLabels={{ open: t.shell.openMenu, close: t.shell.closeMenu }}
    >
      {children}
    </AppShell>
  );
};

export const App = ({ account }: Props) => (
  <HashRouter>
    <BankSyncProvider>
      <Shell account={account}>
        <div className="page">
          <DemoBanner account={account} />
          <Routes>
            <Route path="/" element={<DashboardPage key="expenses" sourceId="expenses" />} />
            <Route path="/shopping" element={<DashboardPage key="shopping" sourceId="shopping" />} />
            <Route path="/transactions" element={<TransactionsPage />} />
            <Route path="/accounts" element={<AccountsPage />} />
            <Route path="/rules" element={<RulesPage />} />
            <Route path="/categories" element={<CategoriesPage />} />
            <Route path="/alerts" element={<AlertsPage />} />
            <Route path="/shopping/receipts" element={<ReceiptsPage />} />
            <Route path="/shopping/scan" element={<ScanPage />} />
            <Route path="/fit/training" element={<TrainingPage />} />
            <Route path="/fit/routine" element={<RoutinePage />} />
            <Route path="/fit/health" element={<HealthPage />} />
            <Route path="/fit/workout" element={<WorkoutPage />} />
            <Route path="/fit/*" element={<Navigate to="/fit/training" replace />} />
            <Route path="*" element={<DashboardPage sourceId="expenses" />} />
          </Routes>
        </div>
      </Shell>
    </BankSyncProvider>
  </HashRouter>
);
