# emforms

Forms, surveys and conversational forms for [EmDash](https://emdashcms.com). Build forms in the EmDash admin,
put them on any page, and read every answer in a built-in inbox. Your data stays in your own database.

- Drag-and-drop builder, 17 question types, pages and show/hide logic
- Classic or conversational (one question at a time), works without JavaScript
- Entries inbox, spam protection, CSV export, email notifications
- Webhooks, Zapier, Make and n8n; daily analytics
- Node (SQLite, libSQL, Postgres) or Cloudflare Workers (D1 and R2)

## Install

```sh
npm install emforms
```

Requires EmDash 1.4+ and Astro 7.4+.

```js
// astro.config.mjs
import { defineConfig } from 'astro/config';
import emdash from 'emdash/astro';
import { emforms, emformsPages } from 'emforms';
export default defineConfig({
  integrations: [
    // Required: the /f/[slug] page (a no-JS submit with an error comes back there with the answers kept)
    // and a dev-server guard for private files.
    emformsPages({ filesDir: './private/forms' }),
    emdash({ plugins: [emforms({ files: { driver: 'local', dir: './private/forms' } })] }),
  ],
});
// Workers: emforms({ files: { driver: 'r2', binding: 'FORMS_FILES' } }) picks the Workers-only entry `emforms/plugin-cf`.
```

```astro
---
import Form from 'emforms/astro/Form.astro';
---
<Form slug="contact" />
```

Every published form also has its own page at `/f/<slug>`. Behind a reverse proxy, set `siteUrl` (`EMDASH_SITE_URL`),
or EmDash refuses no-JS submits with 403.

Entries: `emforms/plugin` (Node + Workers), `emforms/plugin-cf` (Workers only), `emforms/admin`, `emforms/astro` (components entry), `emforms/client`.

## Security notes

> **Never expose `astro dev` publicly** (no `--host 0.0.0.0` on a shared network, no tunnel to a dev server).
> The dev server (Vite) serves files from the whole project folder. `emformsPages()` tells it to refuse the local
> file store folder (`filesDir`, default `./private/forms`) and SQLite files (`*.db`, `*.sqlite`), but other files
> in your project are still reachable. A production build serves only `dist/client`.

- Keep the `local` file store folder out of git and out of the public `uploads` folder. Pass the same folder to
  `emformsPages({ filesDir })` and `emforms({ files: { dir } })`.
- If you set your own Vite `server.fs.deny`, emforms adds its patterns to your list (Vite's defaults are then yours
  to keep).

## License

[MIT](LICENSE) © 2026 Wuzzify
