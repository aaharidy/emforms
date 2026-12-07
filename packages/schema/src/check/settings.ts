/**
 * Settings Checks against the Definition
 */

/**
 * Internal Dependencies
 */
import type { Id } from '../ids';
import type { IssuePath } from '../types/issues';
import type { FormSettings } from '../types/settings';
import { checkCondition } from './conditions';
import { type CheckContext, type CheckIssue, issue } from './context';
import { checkRecallText } from './texts';

/** The field must exist and be `core/email`. */
function checkEmailField(ctx: CheckContext, id: Id, path: IssuePath): CheckIssue[] {
  const hit = ctx.byId.get(id);
  if (!hit) return [issue('draft', path, 'UNKNOWN_FIELD', `Question "${id}" does not exist. Pick an email question.`)];
  return hit.field.type === 'core/email'
    ? []
    : [issue('draft', path, 'NOT_AN_EMAIL_FIELD', `"${id}" is not an email question.`)];
}

/** Reply-to and autoresponder fields, recall in subjects and bodies, integration ids, mapping and conditions. */
export function checkSettings(ctx: CheckContext, settings: FormSettings): CheckIssue[] {
  const out: CheckIssue[] = [];
  settings.notify.forEach((rule, i) => {
    if (rule.replyToField !== undefined)
      out.push(...checkEmailField(ctx, rule.replyToField, ['notify', i, 'replyToField']));
    out.push(...checkRecallText(ctx, rule.subject, ['notify', i, 'subject'], null));
  });
  const auto = settings.autoresponder;
  if (auto) {
    out.push(...checkEmailField(ctx, auto.toField, ['autoresponder', 'toField']));
    out.push(...checkRecallText(ctx, auto.subject, ['autoresponder', 'subject'], null));
    out.push(...checkRecallText(ctx, auto.body, ['autoresponder', 'body'], null));
  }
  const ids = new Set<string>();
  settings.integrations.forEach((use, i) => {
    if (ids.has(use.id))
      out.push(issue('error', ['integrations', i, 'id'], 'DUPLICATE_ID', `Integration id "${use.id}" is used twice.`));
    ids.add(use.id);
    if (use.when) out.push(...checkCondition(ctx, use.when, ['integrations', i, 'when']));
    for (const [target, source] of Object.entries(use.mapping ?? {})) {
      const path: IssuePath = ['integrations', i, 'mapping', target];
      if ('field' in source && !ctx.byId.has(source.field)) {
        out.push(
          issue('draft', path, 'UNKNOWN_FIELD', `Question "${source.field}" does not exist. Map another question.`),
        );
      }
      if ('template' in source) out.push(...checkRecallText(ctx, source.template, path, null));
    }
  });
  return out;
}
