/**
 * Issue Text
 *
 * Plain words for a logic check issue: an empty pick says what to pick, and raw field ids become spine numbers.
 */

/**
 * Internal Dependencies
 */
import type { CheckIssue, FormDefinition } from '@emforms/schema';
import { t } from '@/admin/lib/i18n';
import { spineNumbers } from '@/admin/lib/spine';
import { actionParts } from './rule-model';

/** Which control an issue belongs to inside a rule. */
export type IssueSlot = 'at' | `when:${number}` | `then:${number}` | 'rule';

/** The control that owns the issue (`logic.0.then.1` → `then:1`). */
export function issueSlot(issue: Pick<CheckIssue, 'path'>): IssueSlot {
  const [, , part, index] = issue.path;
  if (part === 'at') return 'at';
  if (part === 'then' && typeof index === 'number') return `then:${index}`;
  if (part === 'when') {
    // `when.all.2.left` → condition 2; a single comparison is condition 0
    const n = issue.path.slice(3).find((p) => typeof p === 'number');
    return `when:${typeof n === 'number' ? n : 0}`;
  }
  return 'rule';
}

/** Readable message for a rule issue. */
export function issueText(issue: CheckIssue, def: FormDefinition): string {
  const slot = issueSlot(issue);
  if (issue.message.includes('""')) {
    if (slot.startsWith('when')) return t('logic.need.question');
    if (slot.startsWith('then')) {
      const rule = def.logic[Number(issue.path[1])];
      const action = rule?.then[Number(slot.slice(5))];
      const kind = action ? actionParts(action).kind : 'show';
      return t(`logic.need.${kind}`);
    }
  }
  return friendlyIds(issue.message, def);
}

/** Quoted field ids in a message become spine numbers; ids no longer in the form read "a deleted question". */
export function friendlyIds(message: string, def: FormDefinition): string {
  const numbers = spineNumbers(def.fields);
  const ids = new Set(def.fields.map((f) => f.id));
  const gone = /^Question "([a-z][a-z0-9_]{0,30})" does not exist\./.exec(message);
  if (gone?.[1] && !ids.has(gone[1])) return `${t('publish.deletedUsed')}${message.slice(gone[0].length)}`;
  return message.replace(/(Question )?"([a-z][a-z0-9_]{0,30})"/g, (m, prefix: string | undefined, id: string) => {
    const num = numbers.get(id);
    if (num) return `${prefix ?? ''}${num}`;
    if (!ids.has(id) && /^[a-z]+_/.test(id)) return t('publish.deletedQuestion');
    return m;
  });
}
