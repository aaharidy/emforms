/**
 * Text Checks: recall tokens and the i18n overlay
 */

/**
 * Internal Dependencies
 */
import { isLanguageTag } from '../answers/formats';
import { i18nKeysOf } from '../i18n/keys';
import { MAX_LANGUAGES } from '../limits';
import { parseRecall } from '../recall/tokens';
import type { IssuePath } from '../types/issues';
import { type CheckContext, type CheckIssue, issue } from './context';

/** Checks tokens of one text; `before` = position the recalled field must come before (null = any). */
export function checkRecallText(
  ctx: CheckContext,
  text: unknown,
  path: IssuePath,
  before: number | null,
): CheckIssue[] {
  if (typeof text !== 'string') return [];
  const out: CheckIssue[] = [];
  for (const token of parseRecall(text)) {
    const hit = ctx.byId.get(token.fieldId);
    if (!hit || ctx.kindOf(hit.field) === 'none') {
      out.push(
        issue(
          'draft',
          path,
          'UNKNOWN_RECALL',
          `${token.raw} points to a question that does not exist or takes no answer.`,
        ),
      );
    } else if (before !== null && hit.index >= before) {
      out.push(
        issue(
          'draft',
          path,
          'RECALL_FORWARD',
          `${token.raw} recalls a later question. Insert only answers of earlier questions.`,
        ),
      );
    }
  }
  return out;
}

/** Recall tokens in labels, descriptions, visible settings, options and endings. */
export function checkRecall(ctx: CheckContext): CheckIssue[] {
  const out: CheckIssue[] = [];
  ctx.def.fields.forEach((f, i) => {
    out.push(...checkRecallText(ctx, f.label, ['fields', i, 'label'], i));
    out.push(...checkRecallText(ctx, f.description, ['fields', i, 'description'], i));
    const s = (f.settings ?? {}) as Record<string, unknown>;
    for (const name of ['body', 'text', 'placeholder'] as const) {
      out.push(...checkRecallText(ctx, s[name], ['fields', i, 'settings', name], i));
    }
  });
  ctx.def.endings.forEach((e, i) => {
    out.push(...checkRecallText(ctx, e.title, ['endings', i, 'title'], null));
    out.push(...checkRecallText(ctx, e.body, ['endings', i, 'body'], null));
  });
  return out;
}

/** Language tags, language count and keys that point nowhere. */
export function checkI18n(ctx: CheckContext): CheckIssue[] {
  const i18n = ctx.def.i18n;
  if (!i18n) return [];
  const out: CheckIssue[] = [];
  if (!isLanguageTag(i18n.default))
    out.push(
      issue(
        'error',
        ['i18n', 'default'],
        'INVALID_LANGUAGE',
        `"${i18n.default}" is not a language tag like en or pt-BR.`,
      ),
    );
  const langs = Object.keys(i18n.translations ?? {});
  if (langs.length > MAX_LANGUAGES)
    out.push(issue('error', ['i18n', 'translations'], 'TOO_MANY_LANGUAGES', `At most ${MAX_LANGUAGES} languages.`));
  const known = i18nKeysOf(ctx.def);
  for (const lang of langs) {
    if (!isLanguageTag(lang))
      out.push(
        issue(
          'error',
          ['i18n', 'translations', lang],
          'INVALID_LANGUAGE',
          `"${lang}" is not a language tag like en or pt-BR.`,
        ),
      );
    if (lang === i18n.default)
      out.push(
        issue(
          'warning',
          ['i18n', 'translations', lang],
          'DEFAULT_TRANSLATED',
          'Translations for the default language are ignored.',
        ),
      );
    for (const key of Object.keys(i18n.translations[lang] ?? {})) {
      if (!known.has(key as never))
        out.push(
          issue(
            'warning',
            ['i18n', 'translations', lang, key],
            'UNKNOWN_I18N_KEY',
            `"${key}" matches no text in the form.`,
          ),
        );
    }
  }
  return out;
}
