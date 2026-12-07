/**
 * Structure Checks: ids, endings, pages, type versions
 */

/**
 * Internal Dependencies
 */
import { CORE_TYPE_VERSIONS, isCoreFieldType, takesAnswer } from '../fields/catalog';
import { JSON_FIELD_NAME_PATTERN } from '../ids';
import { type CheckContext, type CheckIssue, issue } from './context';

/** Unique ids, at least one ending, known type versions, sensible page breaks, counter-safe keys. */
export function checkStructure(ctx: CheckContext): CheckIssue[] {
  const out: CheckIssue[] = [];
  const { def } = ctx;
  const seen = new Set<string>();
  def.fields.forEach((f, i) => {
    if (seen.has(f.id))
      out.push(
        issue(
          'error',
          ['fields', i, 'id'],
          'DUPLICATE_ID',
          `Question id "${f.id}" is used twice. Give each question its own id.`,
        ),
      );
    seen.add(f.id);
    if (isCoreFieldType(f.type) && f.typeVersion > CORE_TYPE_VERSIONS[f.type]) {
      out.push(
        issue(
          'error',
          ['fields', i, 'typeVersion'],
          'UNKNOWN_TYPE_VERSION',
          `typeVersion ${f.typeVersion} of ${f.type} is newer than this plugin. Update emforms.`,
        ),
      );
    }
    if (f.type === 'core/hidden' && f.required === true) {
      out.push(
        issue(
          'warning',
          ['fields', i, 'required'],
          'REQUIRED_IGNORED',
          'Hidden fields are never required; "required" is ignored.',
        ),
      );
    }
    if (!takesAnswer(f.type) && f.required === true) {
      out.push(
        issue(
          'warning',
          ['fields', i, 'required'],
          'REQUIRED_IGNORED',
          `${f.type} takes no answer; "required" is ignored.`,
        ),
      );
    }
    if (!JSON_FIELD_NAME_PATTERN.test(f.id)) {
      out.push(
        issue('error', ['fields', i, 'id'], 'INVALID_ID', `Question id "${f.id}" cannot be used as a counter key.`),
      );
    }
  });
  const breaks = def.fields.map((f) => f.type === 'core/page_break');
  breaks.forEach((isBreak, i) => {
    if (!isBreak) return;
    if (i === 0 || i === breaks.length - 1 || breaks[i - 1] === true) {
      out.push(
        issue('warning', ['fields', i], 'EMPTY_PAGE', 'This page break makes an empty page. Move or remove it.'),
      );
    }
  });
  if (!def.fields.some((f) => f.type !== 'core/page_break' && f.type !== 'core/hidden')) {
    out.push(issue('draft', ['fields'], 'NO_QUESTIONS', 'Add at least one question before you publish.'));
  }
  const endingIds = new Set<string>();
  def.endings.forEach((e, i) => {
    if (endingIds.has(e.id))
      out.push(issue('error', ['endings', i, 'id'], 'DUPLICATE_ID', `Ending id "${e.id}" is used twice.`));
    endingIds.add(e.id);
  });
  if (def.endings.length === 0)
    out.push(issue('error', ['endings'], 'NO_ENDING', 'Add at least one ending (the first one is the default).'));
  const ruleIds = new Set<string>();
  def.logic.forEach((r, i) => {
    if (ruleIds.has(r.id))
      out.push(issue('error', ['logic', i, 'id'], 'DUPLICATE_ID', `Rule id "${r.id}" is used twice.`));
    ruleIds.add(r.id);
  });
  return out;
}
