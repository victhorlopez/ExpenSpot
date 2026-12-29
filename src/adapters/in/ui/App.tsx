import { Button } from '@kit';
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

type Props = { onToggleDemo: () => void; account: GoogleAccount };

const Nav = ({ onToggleDemo, account }: Props) => {
  const { demo, sheetUrl } = useServices();
  const to = useKeepPeriod();
  const bankSync = useBankSync();
  return (
    <header className="topbar">
      <div className="brand"><span className="brand-mark" aria-hidden>€</span>ExpenSpot</div>
      <nav>
        <NavLink to={to('/')} end>Overview</NavLink>
        <NavLink to={to('/transactions')}>Transactions</NavLink>
        <NavLink to="/rules">Rules</NavLink>
        <NavLink to="/alerts">Alerts</NavLink>
        <NavLink to={to('/shopping')} end>Shopping</NavLink>
        <NavLink to={to('/shopping/receipts')}>Receipts</NavLink>
      </nav>
      {bankSync.available && (
        <Button variant="text" size="sm" onClick={bankSync.open}>
          Pull transactions
        </Button>
      )}
      {!account.google && (
        <Button variant={demo ? 'tonal' : 'text'} size="sm" onClick={onToggleDemo}>
          {demo ? 'Demo data · exit' : 'Try demo data'}
        </Button>
      )}
      <AccountButton account={account} sheetUrl={sheetUrl} />
    </header>
  );
};

export const App = ({ onToggleDemo, account }: Props) => (
  <HashRouter>
    <BankSyncProvider>
      <Nav onToggleDemo={onToggleDemo} account={account} />
      <main>
        <Routes>
          <Route path="/" element={<DashboardPage key="expenses" sourceId="expenses" />} />
          <Route path="/shopping" element={<DashboardPage key="shopping" sourceId="shopping" />} />
          <Route path="/transactions" element={<TransactionsPage />} />
          <Route path="/rules" element={<RulesPage />} />
          <Route path="/alerts" element={<AlertsPage />} />
          <Route path="/shopping/receipts" element={<ReceiptsPage />} />
          <Route path="/shopping/scan" element={<ScanPage />} />
          <Route path="*" element={<DashboardPage sourceId="expenses" />} />
        </Routes>
      </main>
    </BankSyncProvider>
  </HashRouter>
);
