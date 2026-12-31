import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import readXlsxFile from 'read-excel-file/node';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { EnableBankingSimulator } from './src/financespot/adapters/enablebanking/simulator';

/** What `npm run dev:sheet` reads. A tab in more than one comes from the last: the first file has old copies of FitSpot's. */
const EXPORTS = ['MaxiSpot - Finance.xlsx', 'MaxiSpot - Fit.xlsx'];

/** `npm run dev:sheet`: serves the tabs of the exported spreadsheets, re-read on every page load. */
const sheetFile = (): Plugin => {
  const files = EXPORTS.map((name) => fileURLToPath(new URL(`./${name}`, import.meta.url))).filter((file) => existsSync(file));
  return {
    name: 'expenspot-sheet-file',
    configureServer(server) {
      if (!files.length)
        throw new Error(`Neither ${EXPORTS.join(' nor ')} found. In Google Sheets use File > Download > .xlsx and save it in the project folder.`);
      server.middlewares.use('/sheet-dev', (_req, res, next) => {
        Promise.all(files.map((file) => readXlsxFile(file, { trim: false }))).then((all) => {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(Object.fromEntries(all.flat().map((s) => [s.sheet, s.data]))));
        }, next);
      });
    },
  };
};

/** `npm run dev`: a pretend Enable Banking with a page to approve or refuse, to try the whole flow without an account. */
const enableBankingSimulator = (): Plugin => ({
  name: 'expenspot-enable-banking-simulator',
  apply: 'serve',
  configureServer(server) {
    const simulator = new EnableBankingSimulator('/enable-banking-dev/approve');
    server.middlewares.use('/enable-banking-dev', (req, res) => {
      const url = new URL(req.url ?? '/', 'http://localhost');
      const id = url.searchParams.get('id') ?? '';
      if (url.pathname === '/approve') {
        const link = (choice: string) => `/enable-banking-dev/decide?id=${encodeURIComponent(id)}&choice=${choice}`;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(`<!doctype html><title>Simulated bank</title><h1>Simulated bank</h1><p>Not a real bank. Let FinanceSpot read your made-up accounts?</p><p><a href="${link('yes')}">Approve</a> · <a href="${link('no')}">Refuse</a></p>`);
        return;
      }
      if (url.pathname === '/decide') {
        res.statusCode = 302;
        res.setHeader('Location', simulator.decide(id, url.searchParams.get('choice') === 'yes') ?? '/');
        res.end();
        return;
      }
      if (url.pathname === '/revoke') {
        simulator.revokeAll();
        res.end('All simulated approvals were withdrawn.');
        return;
      }
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        const answer = simulator.handle({ method: req.method === 'POST' ? 'POST' : 'GET', path: req.url ?? '/', body });
        res.statusCode = answer.status;
        res.setHeader('Content-Type', 'application/json');
        res.end(answer.body);
      });
    });
  },
});

/** Adds sw.js, which keeps this build's files on the device so the app opens offline. */
const offlineApp = (): Plugin => ({
  name: 'expenspot-offline-app',
  apply: 'build',
  generateBundle: {
    order: 'post',
    handler(_options, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith('.map')).sort();
      const page = bundle['index.html'];
      const version = createHash('sha256').update(files.join()).update(page?.type === 'asset' ? page.source : '').digest('hex').slice(0, 12);
      const worker = readFileSync(new URL('./src/maxispot/serviceWorker.js', import.meta.url), 'utf8');
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: worker.replace('__VERSION__', version).replace("['__FILES__']", JSON.stringify(files)),
      });
    },
  },
});

// Served at https://victhorlopez.github.io/MaxiSpot/ in production.
export default defineConfig(({ command, mode }) => {
  // No VITE_ prefix: the key stays in the dev server and is never bundled.
  const geminiKey = loadEnv(mode, process.cwd(), '').GEMINI_API_KEY;
  const localSheet = command === 'serve' && mode === 'sheet';
  return {
    base: command === 'build' ? '/MaxiSpot/' : '/',
    plugins: [react(), tailwindcss(), localSheet && sheetFile(), enableBankingSimulator(), offlineApp()],
    resolve: {
      // The UI kit is the only place that uses Tailwind/shadcn; see src/shared/ui/kit/README.md.
      alias: { '@kit': fileURLToPath(new URL('./src/shared/ui/kit', import.meta.url)) },
    },
    define: {
      __GEMINI_DEV_PROXY__: JSON.stringify(command === 'serve' && !!geminiKey),
      __ENABLE_BANKING_SIMULATOR__: JSON.stringify(command === 'serve'),
      __LOCAL_SHEET__: JSON.stringify(localSheet),
    },
    server: geminiKey
      ? {
          proxy: {
            '/gemini-dev': {
              target: 'https://generativelanguage.googleapis.com',
              changeOrigin: true,
              rewrite: (p) => p.replace(/^\/gemini-dev/, ''),
              headers: { 'x-goog-api-key': geminiKey },
            },
          },
        }
      : undefined,
  };
});
