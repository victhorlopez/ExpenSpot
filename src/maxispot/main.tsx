import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router';
import { captureApprovalReturn } from '../financespot/ui/banksync/approvalReturn';
import { LanguageProvider } from '../shared/ui/i18n/LanguageContext';
import { openSheetFileStores } from './bootstrap/useApps';
import { App } from './ui/App';
import '../shared/ui/layout.css';
import '../financespot/ui/layout.css';
import '../fitspot/ui/layout.css';

// One-time move of data saved under the app's old name (TrackEx).
for (const key of Object.keys(localStorage)) {
  if (!key.startsWith('trackex:')) continue;
  const renamed = `expenspot:${key.slice('trackex:'.length)}`;
  if (localStorage.getItem(renamed) === null) localStorage.setItem(renamed, localStorage.getItem(key)!);
  localStorage.removeItem(key);
}

captureApprovalReturn();

const DEMO_KEY = 'expenspot:demo';
// Demo data is shown when signed out; ?demo=0 (or ?demo=1 to undo) switches to local-only data for the session.
const demoParam = new URLSearchParams(location.search).get('demo');
if (demoParam === '0' || demoParam === '1') sessionStorage.setItem(DEMO_KEY, demoParam);

const sheetFile = __LOCAL_SHEET__ ? await openSheetFileStores() : undefined;

const sampleData = sessionStorage.getItem(DEMO_KEY) !== '0';

// Lets the app open without a connection. Only in the built app: in development it would serve old code.
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider>
      <HashRouter>
        <App sampleData={sampleData} sheetFile={sheetFile} />
      </HashRouter>
    </LanguageProvider>
  </StrictMode>,
);
