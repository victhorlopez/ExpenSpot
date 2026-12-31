import { StrictMode, useMemo } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './adapters/in/ui/App';
import { openLastApp } from './adapters/in/ui/apps';
import { captureApprovalReturn } from './adapters/in/ui/banksync/approvalReturn';
import { I18nProvider } from './adapters/in/ui/i18n/I18nContext';
import { ServicesProvider } from './adapters/in/ui/ServicesContext';
import { createServices, openSheetFileStores } from './bootstrap/container';
import { useGoogleAccount } from './bootstrap/useGoogleAccount';
import './styles.css';

// One-time move of data saved under the app's old name (TrackEx).
for (const key of Object.keys(localStorage)) {
  if (!key.startsWith('trackex:')) continue;
  const renamed = `expenspot:${key.slice('trackex:'.length)}`;
  if (localStorage.getItem(renamed) === null) localStorage.setItem(renamed, localStorage.getItem(key)!);
  localStorage.removeItem(key);
}

captureApprovalReturn();
openLastApp();

const DEMO_KEY = 'expenspot:demo';
// Demo data is shown when signed out; ?demo=0 (or ?demo=1 to undo) switches to local-only data for the session.
const demoParam = new URLSearchParams(location.search).get('demo');
if (demoParam === '0' || demoParam === '1') sessionStorage.setItem(DEMO_KEY, demoParam);

const sheetFile = __LOCAL_SHEET__ ? await openSheetFileStores() : undefined;

const Root = () => {
  const demo = !sheetFile && sessionStorage.getItem(DEMO_KEY) !== '0';
  const account = useGoogleAccount();
  // Signed-in users always see their own data, never the demo.
  const showDemo = demo && !account.google;
  const services = useMemo(
    () => createServices({ demo: showDemo, google: account.google, sheetFile, lastEmail: account.lastEmail }),
    [showDemo, account.google, account.lastEmail],
  );
  return (
    <ServicesProvider services={services}>
      <App key={`${showDemo}:${services.sheetUrl ?? 'local'}`} account={account} />
    </ServicesProvider>
  );
};

// Lets the app open without a connection. Only in the built app: in development it would serve old code.
if (import.meta.env.PROD && 'serviceWorker' in navigator)
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nProvider>
      <Root />
    </I18nProvider>
  </StrictMode>,
);
