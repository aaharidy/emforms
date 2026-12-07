/**
 * Target Fields Route
 *
 * Private POST `integrations/target-fields` (EDITOR): the provider fields of one resource for the mapping table,
 * cached 5 minutes, plus a suggested mapping when a form is given. Editors read it only: no forced refresh.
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
import { type FormDoc, markupToText, takesAnswer } from '@emforms/schema';
import type { SuggestField, TargetFieldsView } from '@emforms/sdk';
import { listTargetFields } from '@/integrations/connections/pickers';
import { FormNotFoundError } from '@/engine/errors';
import { failRoute } from '@/routes/errors';
import { integrationDeps, ROLE, requireRole } from './context';

/** JSON input. */
export const targetFieldsInput = z.object({
  connectionId: z.string().regex(/^con_[0-9A-Z]{26}$/),
  resource: z.string().min(1).max(200),
  formId: z
    .string()
    .regex(/^frm_[0-9A-Z]{26}$/)
    .optional(),
  refresh: z.boolean().optional(),
});

/** Validated input. */
export type TargetFieldsInput = z.infer<typeof targetFieldsInput>;

/** The draft's answer-taking questions as the mapping suggester sees them. */
export function suggestFieldsOf(form: FormDoc): SuggestField[] {
  return form.draft.fields
    .filter((f) => takesAnswer(f.type))
    .map((f) => ({ id: f.id, label: markupToText(f.label), type: f.type }));
}

/** Builds the route. */
export function targetFieldsRoute(activeIds: string[]): PluginRoute<TargetFieldsInput> {
  /** Lists target fields (+ suggestion). DB: 1–2 (+ vault on a cache miss) + the provider call. */
  async function targetFieldsHandler(ctx: RouteContext<TargetFieldsInput>): Promise<TargetFieldsView> {
    try {
      requireRole(ctx, ROLE.editor);
      const d = integrationDeps(ctx, activeIds);
      const { connectionId, resource, formId, refresh } = ctx.input;
      let fields: SuggestField[] | undefined;
      if (formId) {
        const form = await d.repo.forms.get(formId);
        if (!form) throw new FormNotFoundError('This form was deleted.');
        fields = suggestFieldsOf(form);
      }
      return await listTargetFields(d.ports, {
        connectionId,
        resource,
        refresh: refresh === true && d.isAdmin,
        readOnly: !d.isAdmin,
        ...(fields ? { fields } : {}),
      });
    } catch (error) {
      return failRoute(ctx.log, 'integrations/target-fields', error);
    }
  }
  return {
    permission: 'plugins:read',
    methods: ['POST'],
    request: { body: 'json', maxBytes: 1024 },
    input: targetFieldsInput,
    handler: targetFieldsHandler,
  } as PluginRoute<TargetFieldsInput>;
}
