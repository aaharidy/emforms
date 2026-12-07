/**
 * Form Link Redirects
 *
 * When a live form's link changes, EmDash's redirects table sends `/f/<old>` to `/f/<new>` (group `emforms`).
 * Only our own rows are touched. Best effort: a failure is logged and never blocks the link change.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { RedirectAccess, RedirectAccessWithWrite, RedirectInfo } from 'emdash';

/** Redirect group that marks rows emforms owns. */
export const LINK_REDIRECT_GROUP = 'emforms';

/** 302: the old link may be given to another form later, so browsers must not cache the move. */
export const LINK_REDIRECT_STATUS = 302;

/** Pages of 100 read per change (a site has few renamed forms). */
const MAX_PAGES = 5;

/** Path of a form page. */
export function formPath(slug: string): string {
  return `/f/${slug}`;
}

/** What the admin services use. */
export interface AdminLinksRepo {
  /** Sends the old link (and links that already pointed at it) to the new one. DB: 1-5 reads + 1-3 writes. */
  move(from: string, to: string): Promise<void>;
  /** Removes our redirects that start at this link (a form now lives there). DB: 1-5 reads + 0-1 writes. */
  claim(slug: string): Promise<void>;
  /** Removes our redirects that lead to this link (its form is gone). DB: 1-5 reads + 0-n writes. */
  drop(slug: string): Promise<void>;
}

/** Context parts the adapter needs. */
export interface LinksCtx {
  /** Present with the `redirects:write` capability. */
  redirects?: RedirectAccess | RedirectAccessWithWrite;
  /** Plugin log. */
  log?: { warn(message: string, data?: unknown): void };
}

/** True when the access can write. */
function writable(access: RedirectAccess | undefined): access is RedirectAccessWithWrite {
  return Boolean(access?.create && access.update && access.delete);
}

/** Our redirect rows (bounded). */
async function ours(access: RedirectAccess): Promise<RedirectInfo[]> {
  const rows: RedirectInfo[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const res = await access.list({ group: LINK_REDIRECT_GROUP, limit: 100, ...(cursor ? { cursor } : {}) });
    rows.push(...res.items.filter((r) => r.groupName === LINK_REDIRECT_GROUP && !r.isPattern));
    if (!res.hasMore || !res.cursor) break;
    cursor = res.cursor;
  }
  return rows;
}

/** Deletes one row by id (reads its revision first). */
async function remove(access: RedirectAccessWithWrite, id: string): Promise<void> {
  const current = await access.get(id);
  if (current) await access.delete(id, { _rev: current._rev });
}

/** Points one row at a new destination. */
async function repoint(access: RedirectAccessWithWrite, id: string, destination: string): Promise<void> {
  const current = await access.get(id);
  if (current) await access.update(id, { destination, _rev: current._rev });
}

/** Builds the port; a site without the capability gets a no-op. */
export function createLinkRedirects(ctx: LinksCtx): AdminLinksRepo {
  const access = ctx.redirects;
  /** Runs one change; logs instead of throwing. */
  const safely = async (what: string, run: (a: RedirectAccessWithWrite) => Promise<void>): Promise<void> => {
    if (!writable(access)) return;
    try {
      await run(access);
    } catch (error) {
      ctx.log?.warn('form link redirect failed', { what, code: (error as { code?: string }).code ?? 'UNKNOWN' });
    }
  };
  return {
    move: (from, to) =>
      safely('move', async (a) => {
        const source = formPath(from);
        const target = formPath(to);
        const rows = await ours(a);
        for (const r of rows.filter((x) => x.source === target)) await remove(a, r.id);
        for (const r of rows.filter((x) => x.destination === source)) await repoint(a, r.id, target);
        const existing = rows.find((x) => x.source === source);
        if (existing) await repoint(a, existing.id, target);
        else {
          await a.create({
            source,
            destination: target,
            type: LINK_REDIRECT_STATUS,
            groupName: LINK_REDIRECT_GROUP,
          });
        }
      }),
    claim: (slug) =>
      safely('claim', async (a) => {
        const source = formPath(slug);
        for (const r of (await ours(a)).filter((x) => x.source === source)) await remove(a, r.id);
      }),
    drop: (slug) =>
      safely('drop', async (a) => {
        const target = formPath(slug);
        for (const r of (await ours(a)).filter((x) => x.destination === target)) await remove(a, r.id);
      }),
  };
}
