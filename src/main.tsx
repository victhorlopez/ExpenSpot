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
// A link like /expenspot/?demo=1 opens straight into demo mode.
if (new URLSearchParams(location.search).get('demo') === '1') sessionStorage.setItem(DEMO_KEY, '1');

const Root = () => {
  const [demo, setDemo] = useState(() => sessionStorage.getItem(DEMO_KEY) === '1');
  const account = useGoogleAccount();
  const services = useMemo(() => createServices({ demo, google: account.google }), [demo, account.google]);
  const toggle = () => {
    const next = !demo;
    sessionStorage.setItem(DEMO_KEY, next ? '1' : '0');
    setDemo(next);
  };
  return (
    <ServicesProvider services={services}>
      <App key={`${demo}:${services.sheetUrl ?? 'local'}`} onToggleDemo={toggle} account={account} />
    </ServicesProvider>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
