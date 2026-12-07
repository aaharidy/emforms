/**
 * MCP Tool Table (ARCHITECTURE §8.1)
 *
 * Shown to agents as `emforms__<tool>`. Each tool maps to the private route `mcp/<tool>`. EmDash keeps plugin tools
 * off until an admin enables them for the plugin.
 */

/**
 * External Dependencies
 */
import type { ZodType } from 'zod';

/**
 * Internal Dependencies
 */
import { type McpToolName, TOOL_INPUTS } from '../inputs';

/** One MCP tool entry for `definePlugin({ mcp })`. */
export interface McpToolEntry {
  /** What the tool does, for agents. */
  description: string;
  /** Private route name. */
  route: string;
  /** Zod input with `.describe()` on every field. */
  input: ZodType;
  /** Destructive hint. */
  destructive?: boolean;
}

/** What each core tool does. */
const DESCRIPTIONS: Record<McpToolName, string> = {
  list_forms:
    'List forms (id, title, slug, status, mode, field count), newest change first. Paginate with `cursor`. ' +
    'Next: get_form for one form.',
  get_form:
    'Get one form: the full draft definition (fields, logic, endings, display) and a settings summary. ' +
    'Never returns notification addresses, connections or secrets.',
  create_form:
    'Create a new DRAFT form from a title and an optional definition (validated; errors name the path and the fix). ' +
    'It does not publish: call publish_form after a review.',
  update_form_draft:
    'Replace the draft title and/or definition of a form. The live form does not change until publish_form. ' +
    'Returns warnings for unfinished rules that would block publishing.',
  publish_form: 'Publish the draft as the next live revision at /f/<slug> (site admins only). Visitors see it at once.',
  list_entries:
    'List entries of a form inside a createdAt window (`from`/`to`, at most 93 days), up to 50 per page, newest ' +
    'first. Needs a role that may view entries (site setting). Answers are cut to 500 characters; personal-data ' +
    'answers are hidden unless `includePii` is true.',
  get_entry:
    'Get one entry with its answers as text. Needs a role that may view entries; personal data is hidden unless ' +
    '`includePii` is true.',
  get_form_report:
    'Daily counter totals for a form over up to 366 days: views, starts, completes, completion rate (completes ÷ ' +
    'starts) and inbox counts. Aggregates only, never answers.',
  delete_entries:
    'Delete up to 50 entries for good, with their files (site admins only). This cannot be undone; prefer moving ' +
    'them to trash in the admin.',
};

/** Tools that change live data in a way that cannot be undone or that visitors see at once. */
const DESTRUCTIVE: ReadonlySet<McpToolName> = new Set(['publish_form', 'delete_entries']);

/** Core MCP tools. */
export function coreToolTable(): Record<McpToolName, McpToolEntry> {
  const out = {} as Record<McpToolName, McpToolEntry>;
  for (const name of Object.keys(DESCRIPTIONS) as McpToolName[]) {
    out[name] = {
      description: DESCRIPTIONS[name],
      route: `mcp/${name}`,
      input: TOOL_INPUTS[name],
      ...(DESTRUCTIVE.has(name) ? { destructive: true } : {}),
    };
  }
  return out;
}
