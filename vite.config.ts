import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import readXlsxFile from 'read-excel-file/node';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/** `npm run dev:sheet`: serves the tabs of an exported ExpenSpot.xlsx, re-read on every page load. */
const sheetFile = (): Plugin => {
  const file = fileURLToPath(new URL('./ExpenSpot.xlsx', import.meta.url));
  return {
    name: 'expenspot-sheet-file',
    configureServer(server) {
      if (!existsSync(file))
        throw new Error('ExpenSpot.xlsx not found. In Google Sheets use File > Download > .xlsx and save it in the project folder.');
      server.middlewares.use('/sheet-dev', (_req, res, next) => {
        readXlsxFile(file, { trim: false }).then((sheets) => {
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(Object.fromEntries(sheets.map((s) => [s.sheet, s.data]))));
        }, next);
      });
    },
  };
};

// Served at https://victhorlopez.github.io/ExpenSpot/ in production.
export default defineConfig(({ command, mode }) => {
  // No VITE_ prefix: the key stays in the dev server and is never bundled.
  const geminiKey = loadEnv(mode, process.cwd(), '').GEMINI_API_KEY;
  const localSheet = command === 'serve' && mode === 'sheet';
  return {
    base: command === 'build' ? '/ExpenSpot/' : '/',
    plugins: [react(), tailwindcss(), localSheet && sheetFile()],
    resolve: {
      // The UI kit is the only place that uses Tailwind/shadcn; see src/adapters/in/ui/kit/README.md.
      alias: { '@kit': fileURLToPath(new URL('./src/adapters/in/ui/kit', import.meta.url)) },
    },
    define: {
      __GEMINI_DEV_PROXY__: JSON.stringify(command === 'serve' && !!geminiKey),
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
