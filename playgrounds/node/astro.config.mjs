// emforms playground: EmDash 1.4 + Node adapter + SQLite. Port 4500 (dev and production).
import node from '@astrojs/node';
import react from '@astrojs/react';
import { defineConfig } from 'astro/config';
import emdash, { local } from 'emdash/astro';
import { sqlite } from 'emdash/db';
import { emforms, emformsPages } from 'emforms';

export default defineConfig({
  output: 'server',
  adapter: node({ mode: 'standalone' }),
  server: { port: 4500, host: '127.0.0.1' },
  integrations: [
    react(),
    // The /f/[slug] page (no-JS rejects come back here, never cached).
    emformsPages(),
    emdash({
      // Loopback origin: the production build's request URL says localhost, so no-JS submits need this for CSRF.
      siteUrl: process.env.EMDASH_SITE_URL ?? 'http://127.0.0.1:4500',
      database: sqlite({ url: 'file:./data.db' }),
      storage: local({ directory: './uploads', baseUrl: '/_emdash/api/media/file' }),
      // No Google Fonts download at build (it fails often); the admin falls back to system fonts.
      fonts: false,
      plugins: [emforms({ files: { driver: 'local', dir: './private/forms' } })],
    }),
  ],
  devToolbar: { enabled: false },
  // Workspace-only fix: Vite does not discover react-dom/client here (admin hydration fails in dev).
  vite: { optimizeDeps: { include: ['react-dom/client'] } },
});
