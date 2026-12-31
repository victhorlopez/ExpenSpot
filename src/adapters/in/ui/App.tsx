import { AppShell, Banner, Brand, Button, Icon, NavItem } from '@kit';
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router';
import type { GoogleAccount } from '../../../bootstrap/useGoogleAccount';
import { AlertsPage } from './alerts/AlertsPage';
import { AccountButton } from './account/AccountButton';
import { BankSyncProvider, useBankSync } from './banksync/BankSync';
import { DashboardPage } from './dashboard/DashboardPage';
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

const Nav = () => {
  const to = useKeepPeriod();
  return (
    <>
      <NavItem icon="chart-pie"><NavLink to={to('/')} end>Overview</NavLink></NavItem>
      <NavItem icon="transfer"><NavLink to={to('/transactions')}>Transactions</NavLink></NavItem>
      <NavItem icon="wand"><NavLink to="/rules">Rules</NavLink></NavItem>
      <NavItem icon="tag"><NavLink to="/categories">Categories</NavLink></NavItem>
      <NavItem icon="bell"><NavLink to="/alerts">Budgets</NavLink></NavItem>
      <NavItem icon="basket"><NavLink to={to('/shopping')} end>Shopping</NavLink></NavItem>
      <NavItem icon="receipt"><NavLink to={to('/shopping/receipts')}>Receipts</NavLink></NavItem>
    </>
  );
};

const AppActions = ({ account }: Props) => {
  const { sheetUrl } = useServices();
  const bankSync = useBankSync();
  return (
    <>
      {bankSync.available && (
        <Button variant="tonal" onClick={bankSync.open}><Icon name="refresh" /> Pull transactions</Button>
      )}
      <AccountButton account={account} sheetUrl={sheetUrl} />
    </>
  );
};

const DemoBanner = ({ account }: Props) => {
  const { demo } = useServices();
  if (!demo) return null;
  const { state, signIn } = account;
  return (
    <Banner>
      <span>
        <strong>You're viewing sample data.</strong> Sign in with Google to track your own expenses.
      </span>
      {state.status === 'signed-out' && (
        <Button variant="outlined" size="sm" onClick={signIn}>Sign in</Button>
      )}
    </Banner>
  );
};

export const App = ({ account }: Props) => (
  <HashRouter>
    <BankSyncProvider>
      <AppShell brand={<Brand mark="€" name="ExpenSpot" />} nav={<Nav />} footer={<AppActions account={account} />}>
        <div className="page">
          <DemoBanner account={account} />
          <Routes>
            <Route path="/" element={<DashboardPage key="expenses" sourceId="expenses" />} />
            <Route path="/shopping" element={<DashboardPage key="shopping" sourceId="shopping" />} />
            <Route path="/transactions" element={<TransactionsPage />} />
            <Route path="/rules" element={<RulesPage />} />
            <Route path="/categories" element={<CategoriesPage />} />
            <Route path="/alerts" element={<AlertsPage />} />
            <Route path="/shopping/receipts" element={<ReceiptsPage />} />
            <Route path="/shopping/scan" element={<ScanPage />} />
            <Route path="*" element={<DashboardPage sourceId="expenses" />} />
          </Routes>
        </div>
      </AppShell>
    </BankSyncProvider>
  </HashRouter>
);
