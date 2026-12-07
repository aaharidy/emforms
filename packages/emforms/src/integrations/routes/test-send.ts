/**
 * Test Send Route
 *
 * Private POST `integrations/test` (EDITOR+): one real delivery for a use (saved, or still in the builder), outside the outbox. Shown, not stored.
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
import { integrationUseSchema } from '@emforms/schema';
import type { CheckView } from '@emforms/sdk';
import { testSend } from '@/integrations/connections/test-send';
import { capabilitiesFor } from '@/routes/admin/shared/roles';
import { loadSettings } from '@/routes/admin/shared/settings';
import { failRoute } from '@/routes/errors';
import { integrationDeps, ROLE, requireRole } from './context';

/** JSON input: a saved use id, or the use as the builder has it now. */
export const testSendInput = z
  .object({
    formId: z.string().regex(/^frm_[0-9A-Z]{26}$/),
    useId: z.string().max(64).optional(),
    use: integrationUseSchema.optional(),
  })
  .refine((v) => v.useId !== undefined || v.use !== undefined, { message: 'Send useId or use' });

/** Validated input. */
export type TestSendInput = z.infer<typeof testSendInput>;

/** Builds the route. */
export function testSendRoute(activeIds: string[]): PluginRoute<TestSendInput> {
  /** Sends one test delivery. DB: 3–5 + the delivery. */
  async function testSendHandler(ctx: RouteContext<TestSendInput>): Promise<CheckView & { sample: boolean }> {
    try {
      requireRole(ctx, ROLE.editor);
      const d = integrationDeps(ctx, activeIds);
      let use = ctx.input.use;
      if (!use) {
        const form = await d.repo.forms.get(ctx.input.formId);
        use = form?.settings.integrations.find((u) => u.id === ctx.input.useId);
      }
      if (!use) {
        return {
          ok: false,
          code: 'INTEGRATION_REMOVED',
          message: 'Save the form first, then test again.',
          sample: false,
        };
      }
      const settings = await loadSettings(ctx.kv);
      const realEntries = capabilitiesFor(ctx.user?.role ?? 0, settings.general.entriesRole).viewEntries;
      return await testSend(d.ports, d.repo, { formId: ctx.input.formId, use: { ...use, enabled: true }, realEntries });
    } catch (error) {
      return failRoute(ctx.log, 'integrations/test', error);
    }
  }
  return {
    permission: 'plugins:read',
    methods: ['POST'],
    request: { body: 'json', maxBytes: 65_536 },
    input: testSendInput,
    handler: testSendHandler,
  } as PluginRoute<TestSendInput>;
}
