/**
 * MCP Entry and Report Tools
 *
 * list_entries (bounded `createdAt` window, ≤ 50), get_entry, delete_entries (ADMIN, destructive) and
 * get_form_report (daily counters only, never answers).
 */

/**
 * EmDash / Astro Dependencies
 */
import type { RouteContext } from 'emdash';

/**
 * Internal Dependencies
 */
import type { AddonDefinition } from '@emforms/sdk';
import { countersFor } from '@/engine/counters';
import type { EngineDeps } from '@/engine/deps';
import { deleteEntries } from '@/engine/entries';
import { ForbiddenRoleError } from '@/engine/errors';
import { DAY_MS } from '@/engine/time';
import { mayViewEntries, ROLE } from '../access';
import { McpInputError, McpNotFoundError } from '../errors';
import { MCP_PAGE_MAX, MCP_REPORT_MAX_DAYS, MCP_WINDOW_MAX_DAYS, type McpInput, ROUTE_INPUTS } from '../inputs';
import { type McpRouteEnv, mcpRoute } from '../route';
import { entryView } from '../views';

/** Default page size. */
const DEFAULT_LIMIT = 20;

/** True when personal data may be shown. DB: 0–1. */
async function showPii(ctx: RouteContext<unknown>, asked: boolean | undefined): Promise<boolean> {
  return asked === true && (await mayViewEntries(ctx.kv, ctx.user?.role ?? 0));
}

/** Same rule as the inbox: a role that may not see entries gets no entry data at all. */
async function requireEntries(ctx: RouteContext<unknown>): Promise<void> {
  if (!(await mayViewEntries(ctx.kv, ctx.user?.role ?? 0))) {
    throw new ForbiddenRoleError('Your role cannot do this.', { action: 'entries.view' });
  }
}

/** Checks the window. */
function checkWindow(from: string, to: string): void {
  const span = Date.parse(to) - Date.parse(from);
  if (!(span > 0)) throw new McpInputError('`to` must be after `from`.');
  if (span > MCP_WINDOW_MAX_DAYS * DAY_MS) {
    throw new McpInputError(`The window is over ${MCP_WINDOW_MAX_DAYS} days. Split it into smaller windows.`);
  }
}

/** Revision definitions by rev, read once each. DB: 1 per new rev (cached per isolate). */
async function definitions(deps: EngineDeps, formId: string, revs: number[]) {
  const out = new Map<number, Awaited<ReturnType<EngineDeps['repo']['revisions']['get']>>>();
  for (const rev of new Set(revs)) out.set(rev, await deps.repo.revisions.get(formId, rev));
  return out;
}

/** One page of entries. DB: 1 page + 1 per revision + 0–1. */
async function listEntries(
  deps: EngineDeps,
  ctx: RouteContext<unknown>,
  input: McpInput<'list_entries'>,
  addons: AddonDefinition[],
) {
  await requireEntries(ctx);
  checkWindow(input.from, input.to);
  if (!(await deps.repo.forms.get(input.formId))) {
    throw new McpNotFoundError('FORM_NOT_FOUND', `No form ${input.formId}. Call list_forms.`);
  }
  const page = await deps.repo.entries.page({
    formId: input.formId,
    status: input.status ?? 'new',
    from: input.from,
    to: input.to,
    limit: Math.min(input.limit ?? DEFAULT_LIMIT, MCP_PAGE_MAX),
    ...(input.cursor ? { cursor: input.cursor } : {}),
  });
  const pii = await showPii(ctx, input.includePii);
  const defs = await definitions(
    deps,
    input.formId,
    page.items.map((i) => i.doc.formRev),
  );
  return {
    items: page.items.map((i) => entryView(i.id, i.doc, defs.get(i.doc.formRev)?.definition ?? null, pii, addons)),
    cursor: page.cursor,
    hasMore: page.hasMore,
    piiShown: pii,
  };
}

/** Builds the entry and report tool routes. */
export function entryToolRoutes(env: McpRouteEnv) {
  return {
    'mcp/list_entries': mcpRoute(env, {
      name: 'mcp/list_entries',
      input: ROUTE_INPUTS.list_entries,
      permission: 'plugins:read',
      role: ROLE.editor,
      run: ({ deps, ctx, input, addons }) => listEntries(deps, ctx as RouteContext<unknown>, input, addons),
    }),
    'mcp/get_entry': mcpRoute(env, {
      name: 'mcp/get_entry',
      input: ROUTE_INPUTS.get_entry,
      permission: 'plugins:read',
      role: ROLE.editor,
      /** Reads one entry. DB: 2–3. */
      run: async ({ deps, ctx, input, addons }) => {
        await requireEntries(ctx as RouteContext<unknown>);
        const entry = await deps.repo.entries.get(input.entryId);
        if (!entry) throw new McpNotFoundError('ENTRY_NOT_FOUND', `No entry ${input.entryId}. Call list_entries.`);
        const revision = await deps.repo.revisions.get(entry.formId, entry.formRev);
        const pii = await showPii(ctx as RouteContext<unknown>, input.includePii);
        return { ...entryView(input.entryId, entry, revision?.definition ?? null, pii, addons), piiShown: pii };
      },
    }),
    'mcp/delete_entries': mcpRoute(env, {
      name: 'mcp/delete_entries',
      input: ROUTE_INPUTS.delete_entries,
      permission: 'plugins:manage',
      role: ROLE.admin,
      /** Deletes entries with their files and outbox docs for good. DB: about 4 + 1 per day. */
      run: async ({ deps, input }) => ({ deleted: await deleteEntries(deps, input.ids) }),
    }),
    'mcp/get_form_report': mcpRoute(env, {
      name: 'mcp/get_form_report',
      input: ROUTE_INPUTS.get_form_report,
      permission: 'plugins:read',
      role: ROLE.editor,
      /** Sums daily counters. DB: 1 + 1 per 100 days. */
      run: async ({ deps, input }) => {
        const to = input.to ?? new Date(deps.clock.now()).toISOString().slice(0, 10);
        const from = input.from ?? new Date(Date.parse(to) - 29 * DAY_MS).toISOString().slice(0, 10);
        const days = (Date.parse(to) - Date.parse(from)) / DAY_MS + 1;
        if (days < 1) throw new McpInputError('`to` must be on or after `from`.');
        if (days > MCP_REPORT_MAX_DAYS) throw new McpInputError(`Ask for at most ${MCP_REPORT_MAX_DAYS} days.`);
        if (!(await deps.repo.forms.get(input.formId))) {
          throw new McpNotFoundError('FORM_NOT_FOUND', `No form ${input.formId}. Call list_forms.`);
        }
        const key = (d: string) => d.replace(/-/g, '');
        const t = await countersFor(deps.repo.counters, input.formId, key(from), key(to));
        return {
          formId: input.formId,
          from,
          to,
          views: t.views,
          starts: t.starts,
          completes: t.completes,
          completionRate: Math.round(t.completionRate * 1000) / 1000,
          inbox: t.tabs,
        };
      },
    }),
  };
}
