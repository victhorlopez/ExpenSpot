import { Button } from '@kit';
import { useEffect, useState } from 'react';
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

type Props = { account: GoogleAccount };

const Nav = ({ account }: Props) => {
  const { sheetUrl } = useServices();
  const to = useKeepPeriod();
  const bankSync = useBankSync();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [pathname]);
  return (
    <header className={`topbar ${menuOpen ? 'menu-open' : ''}`}>
      <div className="brand"><span className="brand-mark" aria-hidden>€</span>ExpenSpot</div>
      <button
        type="button"
        className="menu-toggle"
        aria-label={menuOpen ? 'Close menu' : 'Open menu'}
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((o) => !o)}
      >
        {menuOpen ? '✕' : '☰'}
      </button>
      <nav>
        <NavLink to={to('/')} end>Overview</NavLink>
        <NavLink to={to('/transactions')}>Transactions</NavLink>
        <NavLink to="/rules">Rules</NavLink>
        <NavLink to="/alerts">Alerts</NavLink>
        <NavLink to={to('/shopping')} end>Shopping</NavLink>
        <NavLink to={to('/shopping/receipts')}>Receipts</NavLink>
      </nav>
      <div className="topbar-actions">
      {bankSync.available && (
        <Button variant="text" size="sm" onClick={bankSync.open}>
          Pull transactions
        </Button>
      )}
      <AccountButton account={account} sheetUrl={sheetUrl} />
      </div>
    </header>
  );
};

const DemoBanner = ({ account }: Props) => {
  const { demo } = useServices();
  if (!demo) return null;
  const { state, signIn } = account;
  return (
    <div className="demo-banner" role="note">
      <span>
        <strong>You're viewing sample data.</strong> Sign in with Google to track your own expenses.
      </span>
      {state.status === 'signed-out' && (
        <Button variant="tonal" size="sm" onClick={signIn}>Sign in</Button>
      )}
    </div>
  );
};

export const App = ({ account }: Props) => (
  <HashRouter>
    <BankSyncProvider>
      <Nav account={account} />
      <DemoBanner account={account} />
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
