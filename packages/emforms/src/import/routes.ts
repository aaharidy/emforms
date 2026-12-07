/**
 * Import Routes (ADMIN only)
 *
 * Private POST `import/official/dry-run`, `import/official/form`, `import/official/entries`. The import page reads
 * the official plugin's routes in the browser and posts what it got here.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PluginRoute, RouteContext } from 'emdash';

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { ROLE, requireRole } from '@/mcp/access';
import type { ResolvedEmformsOptions } from '@/options';
import { enginePorts } from '@/plugin/ports';
import { failRoute } from '@/routes/errors';
import { ImportError } from './errors';
import { officialFormSchema, officialSubmissionSchema } from './official/source';
import { dryRun, ENTRY_BATCH, importEntries, importForm } from './service';

/** Input of `import/official/dry-run`. */
const dryRunInput = z.strictObject({ forms: z.array(z.unknown()).max(100) });

/** Input of `import/official/form`. */
const formInput = z.strictObject({ form: z.unknown(), withEntries: z.boolean().default(false) });

/** Input of `import/official/entries`. */
const entriesInput = z.strictObject({
  sourceFormId: z.string().min(1).max(100),
  submissions: z.array(z.unknown()).max(ENTRY_BATCH),
});

/** Parses one official form or fails with a readable code. */
function readForm(raw: unknown) {
  const r = officialFormSchema.safeParse(raw);
  if (!r.success)
    throw new ImportError('IMPORT_UNREADABLE', 'This form could not be read. Update the forms plugin and try again.');
  return r.data;
}

/** Builds one ADMIN route. */
function adminRoute<S extends z.ZodType>(
  name: string,
  input: S,
  options: ResolvedEmformsOptions,
  ids: string[],
  run: (deps: Awaited<ReturnType<typeof enginePorts>>['deps'], input: z.output<S>) => Promise<unknown>,
): PluginRoute {
  /** Checks the role, runs the use case, maps errors. */
  async function importHandler(ctx: RouteContext<z.output<S>>): Promise<unknown> {
    try {
      requireRole(ctx as RouteContext<unknown>, ROLE.admin);
      const { deps } = await enginePorts(ctx, options, ids);
      return await run(deps, ctx.input);
    } catch (error) {
      return failRoute(ctx.log, name, error);
    }
  }
  return {
    permission: 'plugins:manage',
    methods: ['POST'],
    request: { body: 'json', maxBytes: 1024 * 1024 },
    input,
    handler: importHandler,
  } as unknown as PluginRoute;
}

/** Every import route. */
export function importRoutes(options: ResolvedEmformsOptions, ids: string[]): Record<string, PluginRoute> {
  return {
    /** Maps every form and reports what would change. DB: 1 + 1 per form. */
    'import/official/dry-run': adminRoute('import/official/dry-run', dryRunInput, options, ids, async (deps, input) => {
      const forms = input.forms
        .map((f) => officialFormSchema.safeParse(f))
        .filter((r) => r.success)
        .map((r) => r.data);
      return { forms: await dryRun(deps, forms), unreadable: input.forms.length - forms.length };
    }),
    /** Imports one form as a draft. DB: about 4 (+5 with entries). */
    'import/official/form': adminRoute('import/official/form', formInput, options, ids, (deps, input) =>
      importForm(deps, readForm(input.form), input.withEntries),
    ),
    /** Imports up to 10 submissions. DB: ≤ 3 + 1 per entry + 1–3 per day. */
    'import/official/entries': adminRoute('import/official/entries', entriesInput, options, ids, (deps, input) => {
      const subs = input.submissions.map((s) => officialSubmissionSchema.safeParse(s)).filter((r) => r.success);
      return importEntries(
        deps,
        input.sourceFormId,
        subs.map((r) => r.data),
      );
    }),
  };
}
