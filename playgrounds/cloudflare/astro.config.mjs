// emforms playground: EmDash 1.4 + Cloudflare adapter + local D1/R2. Port 4510 (dev and wrangler dev).
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import { d1, r2 } from '@emdash-cms/cloudflare';
import { defineConfig } from 'astro/config';
import emdash from 'emdash/astro';
import { emforms, emformsPages } from 'emforms';

export default defineConfig({
  output: 'server',
  adapter: cloudflare(),
  server: { port: 4510, host: '127.0.0.1' },
  integrations: [
    react(),
    // The /f/[slug] page (no-JS rejects come back here, never cached).
    emformsPages(),
    emdash({
      database: d1({ binding: 'DB', session: 'auto', coalesce: true }),
      storage: r2({ binding: 'MEDIA' }),
      // No Google Fonts download at build (it fails often); the admin falls back to system fonts.
      fonts: false,
      plugins: [emforms({ files: { driver: 'r2', binding: 'FORMS_FILES' } })],
    }),
  ],
  devToolbar: { enabled: false },
  // Workspace-only fix: Vite does not discover react-dom/client here (admin hydration fails in dev).
  vite: { optimizeDeps: { include: ['react-dom/client'] } },
});
