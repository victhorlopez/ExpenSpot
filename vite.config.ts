import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Served at https://victhorlopez.github.io/ExpenSpot/ in production.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/ExpenSpot/' : '/',
  plugins: [react(), tailwindcss()],
  resolve: {
    // The UI kit is the only place that uses Tailwind/shadcn; see src/adapters/in/ui/kit/README.md.
    alias: { '@kit': fileURLToPath(new URL('./src/adapters/in/ui/kit', import.meta.url)) },
  },
}));
