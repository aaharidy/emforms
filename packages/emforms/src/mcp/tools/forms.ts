/**
 * MCP Form Tools
 *
 * list_forms, get_form, create_form, update_form_draft (drafts only; never publish), publish_form (ADMIN).
 */

/**
 * Internal Dependencies
 */
import { createEmptyDefinition, SLUG_PATTERN } from '@emforms/schema';
import type { EngineDeps } from '@/engine/deps';
import { createForm, type FormWrite, publishForm, saveFormDraft } from '@/engine/forms';
import { ROLE } from '../access';
import { McpConflictError, McpInputError, McpNotFoundError } from '../errors';
import { checkDefinition } from '../field-types';
import { MCP_PAGE_MAX, type McpInput, ROUTE_INPUTS } from '../inputs';
import { type McpRouteEnv, mcpRoute } from '../route';
import { formDetail, formSummary } from '../views';

/** Default page size. */
const DEFAULT_LIMIT = 20;

/** Turns a title into a slug ("Contact us!" → "contact-us"). */
export function slugify(title: string): string {
  const s = title
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '');
  return SLUG_PATTERN.test(s) ? s : 'form';
}

/** Picks a free slug: the asked one must be free; a derived one gets `-2`, `-3`… DB: 1. */
async function freeSlug(deps: EngineDeps, asked: string | undefined, title: string): Promise<string> {
  const used = new Set((await deps.repo.forms.listAll()).map((f) => f.doc.slug));
  if (asked) {
    if (used.has(asked)) throw new McpInputError(`Slug "${asked}" is used by another form. Pick another slug.`);
    return asked;
  }
  const base = slugify(title);
  for (let n = 1; n < 1000; n++) {
    const s = n === 1 ? base : `${base.slice(0, 58)}-${n}`;
    if (!used.has(s)) return s;
  }
  throw new McpInputError('Could not find a free slug. Pass a `slug`.');
}

/** Maps a failed engine write to an MCP error. */
function failed(w: Exclude<FormWrite, { ok: true }>, formId: string): never {
  if (w.code === 'NOT_FOUND') throw new McpNotFoundError('FORM_NOT_FOUND', `No form ${formId}. Call list_forms.`);
  if (w.code === 'SLUG_TAKEN') {
    throw new McpConflictError('Another published form uses this slug. Rename one of them in the form builder.');
  }
  if (w.code === 'BAD_SLUG') throw new McpInputError('Use a slug of lower-case letters, digits and dashes.');
  throw new McpConflictError('The form changed at the same time. Read it again with get_form and retry.');
}

/** Lists forms, newest change first. DB: 1. */
async function listForms(deps: EngineDeps, input: McpInput<'list_forms'>) {
  const all = (await deps.repo.forms.listAll()).sort((a, b) => b.doc.updatedAt.localeCompare(a.doc.updatedAt));
  const start = Math.max(0, Number.parseInt(input.cursor ?? '0', 10) || 0);
  const limit = Math.min(input.limit ?? DEFAULT_LIMIT, MCP_PAGE_MAX);
  const page = all.slice(start, start + limit);
  const hasMore = start + limit < all.length;
  return { items: page.map((f) => formSummary(f.id, f.doc)), cursor: hasMore ? String(start + limit) : null, hasMore };
}

/** Reads one form. DB: 1. */
async function getForm(deps: EngineDeps, formId: string) {
  const doc = await deps.repo.forms.get(formId);
  if (!doc) throw new McpNotFoundError('FORM_NOT_FOUND', `No form ${formId}. Call list_forms.`);
  return formDetail(formId, doc);
}

/** Builds the form tool routes. */
export function formToolRoutes(env: McpRouteEnv) {
  return {
    'mcp/list_forms': mcpRoute(env, {
      name: 'mcp/list_forms',
      input: ROUTE_INPUTS.list_forms,
      permission: 'plugins:read',
      role: ROLE.editor,
      run: ({ deps, input }) => listForms(deps, input),
    }),
    'mcp/get_form': mcpRoute(env, {
      name: 'mcp/get_form',
      input: ROUTE_INPUTS.get_form,
      permission: 'plugins:read',
      role: ROLE.editor,
      run: ({ deps, input }) => getForm(deps, input.formId),
    }),
    'mcp/create_form': mcpRoute(env, {
      name: 'mcp/create_form',
      input: ROUTE_INPUTS.create_form,
      permission: 'plugins:read',
      role: ROLE.editor,
      /** Creates a draft (DB: 2–3); never publishes. */
      run: async ({ deps, input, addons }) => {
        const checked =
          input.definition === undefined
            ? { definition: createEmptyDefinition(), warnings: [] }
            : checkDefinition(input.definition, 'draft', addons);
        const slug = await freeSlug(deps, input.slug, input.title);
        const w = await createForm(deps, { title: input.title, slug, definition: checked.definition });
        if (!w.ok) failed(w, '');
        return { ...formSummary(w.id, w.doc), warnings: checked.warnings };
      },
    }),
    'mcp/update_form_draft': mcpRoute(env, {
      name: 'mcp/update_form_draft',
      input: ROUTE_INPUTS.update_form_draft,
      permission: 'plugins:read',
      role: ROLE.editor,
      /** Saves the draft (DB: 2); the live form is unchanged until publish_form. */
      run: async ({ deps, input, addons }) => {
        if (input.title === undefined && input.definition === undefined) {
          throw new McpInputError('Pass `title`, `definition` or both.');
        }
        const checked = input.definition === undefined ? null : checkDefinition(input.definition, 'draft', addons);
        const w = await saveFormDraft(deps, input.formId, {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(checked ? { draft: checked.definition } : {}),
        });
        if (!w.ok) failed(w, input.formId);
        return { ...formSummary(w.id, w.doc), warnings: checked?.warnings ?? [] };
      },
    }),
    'mcp/publish_form': mcpRoute(env, {
      name: 'mcp/publish_form',
      input: ROUTE_INPUTS.publish_form,
      permission: 'plugins:manage',
      role: ROLE.admin,
      /** Publishes the draft as the next revision (DB: 6–7) after the publish-mode check. */
      run: async ({ deps, input, addons }) => {
        const doc = await deps.repo.forms.get(input.formId);
        if (!doc) throw new McpNotFoundError('FORM_NOT_FOUND', `No form ${input.formId}. Call list_forms.`);
        checkDefinition(doc.draft, 'publish', addons);
        const w = await publishForm(deps, input.formId);
        if (!w.ok) failed(w, input.formId);
        return { ...formSummary(w.id, w.doc), path: `/f/${w.doc.slug}` };
      },
    }),
  };
}
