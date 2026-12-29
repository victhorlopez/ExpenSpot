import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

// Served at https://victhorlopez.github.io/ExpenSpot/ in production.
export default defineConfig(({ command, mode }) => {
  // No VITE_ prefix: the key stays in the dev server and is never bundled.
  const geminiKey = loadEnv(mode, process.cwd(), '').GEMINI_API_KEY;
  return {
    base: command === 'build' ? '/ExpenSpot/' : '/',
    plugins: [react(), tailwindcss()],
    resolve: {
      // The UI kit is the only place that uses Tailwind/shadcn; see src/adapters/in/ui/kit/README.md.
      alias: { '@kit': fileURLToPath(new URL('./src/adapters/in/ui/kit', import.meta.url)) },
    },
    define: { __GEMINI_DEV_PROXY__: JSON.stringify(command === 'serve' && !!geminiKey) },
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
