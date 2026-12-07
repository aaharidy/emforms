<div align="center">

# emforms

**Forms, surveys and conversational forms for [EmDash](https://emdashcms.com).**

Build forms in the EmDash admin, put them on any page, and read every answer in a built-in inbox.
Your data stays in your own database. No third-party form service.

[![npm](https://img.shields.io/npm/v/emforms?color=2563eb&label=npm)](https://www.npmjs.com/package/emforms)
[![License: MIT](https://img.shields.io/badge/license-MIT-16a34a)](LICENSE)
[![EmDash 1.4+](https://img.shields.io/badge/EmDash-1.4%2B-111827)](https://emdashcms.com)
[![Node and Workers](https://img.shields.io/badge/runs%20on-Node%20%7C%20Cloudflare%20Workers-f97316)](#install)

[Install](#install) · [Features](#features)

</div>

---

## Why emforms

- **Native to EmDash.** One plugin, its own admin pages, no iframe and no external account.
- **Classic or conversational.** Show the whole form, or one question at a time like a chat.
- **Works without JavaScript.** Every form submits as plain HTML too, so nobody gets locked out.
- **Runs where EmDash runs.** Node (SQLite, libSQL, Postgres) or Cloudflare Workers (D1 and R2).
- **Small on the page.** The form script is about 8 KB gzipped and loads only where a form is shown.

## Features

**Build**
- Drag-and-drop builder with live preview, undo and saved versions
- 17 question types: text, email, phone, number, choice, dropdown, rating, NPS, date, file upload and more
- Pages, show/hide rules and jumps, with a visual logic map
- Endings that use earlier answers ("Thanks, Sara!")
- 3 themes and 4 starter templates

**Collect**
- Entries inbox with star, read, spam and trash, plus CSV export
- Spam protection: honeypot, minimum fill time, rate limit and Cloudflare Turnstile
- Email notifications and an autoresponder
- Private file uploads, never on a public URL
- Data retention per form

**Connect and measure**
- Webhooks, Zapier, Make and n8n, signed and retried automatically
- Daily views, starts, completions and completion rate
- Import from the official EmDash Forms plugin
- MCP tools so AI agents can build forms and read results

## Install

You need EmDash 1.4 or newer and Astro 7.4 or newer.

```sh
npm install emforms
```

Add it to `astro.config.mjs`:

```js
import { defineConfig } from 'astro/config';
import emdash from 'emdash/astro';
import { emforms, emformsPages } from 'emforms';

export default defineConfig({
  integrations: [
    emformsPages({ filesDir: './private/forms' }),
    emdash({
      plugins: [emforms({ files: { driver: 'local', dir: './private/forms' } })],
    }),
  ],
});
```

Open **Forms** in the EmDash admin, create a form and publish it. Then show it on any page:

```astro
---
import Form from 'emforms/astro/Form.astro';
---
<Form slug="contact" />
```

Every published form also gets its own page at `/f/<slug>`.

On Cloudflare Workers, store files in R2 with `emforms({ files: { driver: 'r2', binding: 'FORMS_FILES' } })`.
The [install guide](#install) has the full Node and Workers setup.

## emforms Pro

Coming soon.

## Packages

| Package | What it is |
|---|---|
| [`emforms`](packages/emforms) | The EmDash plugin: admin, routes, storage, Astro components |
| [`@emforms/schema`](packages/schema) | Form and entry types, validation and the logic engine |
| [`@emforms/render`](packages/render) | Server-side HTML, the small client script and theme CSS |
| [`@emforms/sdk`](packages/sdk) | The API for add-ons: question types, integrations, themes |

## Issues

Found a bug? Open an issue. Please report security problems privately through
[GitHub security advisories](https://github.com/aaharidy/emforms/security/advisories/new).

## License

[MIT](LICENSE) © 2026 Wuzzify
