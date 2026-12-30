import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

// The browser talks to the API through the same origin (cookies are same-site); Vite forwards /api.
const apiProxy = { '/api': { target: process.env.VITE_DEV_API_TARGET ?? 'http://localhost:3000' } };

export default defineConfig({
  // Fixed port: the API only accepts this origin (CORS_ORIGINS / WEB_APP_URL), so never fall back to another one.
  server: { port: 5173, strictPort: true, proxy: apiProxy },
  preview: { proxy: apiProxy },
  plugins: [react(), tailwindcss()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/testing/setup.ts'],
    css: false,
  },
});
