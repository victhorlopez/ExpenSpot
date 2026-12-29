import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './adapters/in/ui/App';
import { ServicesProvider } from './adapters/in/ui/ServicesContext';
import { createServices } from './bootstrap/container';
import { useGoogleAccount } from './bootstrap/useGoogleAccount';
import './styles.css';

// One-time move of data saved under the app's old name (TrackEx).
for (const key of Object.keys(localStorage)) {
  if (!key.startsWith('trackex:')) continue;
  const renamed = `expenspot:${key.slice('trackex:'.length)}`;
  if (localStorage.getItem(renamed) === null) localStorage.setItem(renamed, localStorage.getItem(key)!);
  localStorage.removeItem(key);
}

const DEMO_KEY = 'expenspot:demo';
// Demo data is on by default when signed out; ?demo=0 or ?demo=1 overrides it for the session.
const demoParam = new URLSearchParams(location.search).get('demo');
if (demoParam === '0' || demoParam === '1') sessionStorage.setItem(DEMO_KEY, demoParam);

const Root = () => {
  const [demo, setDemo] = useState(() => sessionStorage.getItem(DEMO_KEY) !== '0');
  const account = useGoogleAccount();
  // Signed-in users always see their own data, never the demo.
  const showDemo = demo && !account.google;
  const services = useMemo(
    () => createServices({ demo: showDemo, google: account.google }),
    [showDemo, account.google],
  );
  const toggle = () => {
    const next = !showDemo;
    sessionStorage.setItem(DEMO_KEY, next ? '1' : '0');
    setDemo(next);
  };
  return (
    <ServicesProvider services={services}>
      <App key={`${showDemo}:${services.sheetUrl ?? 'local'}`} onToggleDemo={toggle} account={account} />
    </ServicesProvider>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
