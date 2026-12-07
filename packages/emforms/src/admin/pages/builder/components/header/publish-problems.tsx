/**
 * Publish Problems
 *
 * What blocks publishing, one line per place ("Rule 3", "03: Email") with all its messages, and an "Open rule 3"
 * button that closes the dialog, opens the right tab and puts focus on the thing to fix.
 */

/**
 * External Dependencies
 */
import { Banner } from '@cloudflare/kumo';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { FormDefinition } from '@emforms/schema';
import type { ApiPathError } from '@/admin/lib/api';
import { focusWhenReady } from '@/admin/lib/focus';
import { t } from '@/admin/lib/i18n';
import { useGoTo } from '@/admin/lib/router';
import { spineNumbers } from '@/admin/lib/spine';
import { useBuilder } from '../../context';
import { friendlyIds } from '../../tabs/logic/issue-text';
import { locateProblem } from './locate-problem';

/** One place with its messages. */
export interface ProblemGroup {
  /** Readable place ("Rule 3"). */
  where: string;
  /** Builder tab to fix it in. */
  tab: string;
  /** First path part pair (`logic.2`, `fields.4`), for focus. */
  key: string;
  /** Messages, without repeats. */
  messages: string[];
}

/** Groups problems by place, keeping the first-seen order. */
export function groupProblems(problems: readonly ApiPathError[], def: FormDefinition): ProblemGroup[] {
  const out = new Map<string, ProblemGroup>();
  for (const p of problems) {
    const { where, tab } = locateProblem(p, def);
    const parts = p.path.split('.');
    if (parts[0] === 'draft') parts.shift();
    const key = parts.slice(0, 2).join('.');
    const group = out.get(where) ?? { where, tab, key, messages: [] };
    const message = friendlyIds(p.message, def);
    if (!group.messages.includes(message)) group.messages.push(message);
    out.set(where, group);
  }
  return [...out.values()];
}

/** Button text for a place: "Open rule 3", "Open 03", "Open Settings". */
export function openLabel(group: ProblemGroup, def: FormDefinition): string {
  const [head, index] = group.key.split('.');
  const i = Number(index);
  if (head === 'logic' && Number.isInteger(i)) return t('care.publish.openRule', { n: i + 1 });
  const field = head === 'fields' && Number.isInteger(i) ? def.fields[i] : undefined;
  const num = field ? spineNumbers(def.fields).get(field.id) : undefined;
  if (num) return t('care.publish.openQuestion', { num });
  return t('care.publish.open', { where: group.where });
}

/**
 * Publish Problems Props
 */
export interface PublishProblemsProps {
  /**
   * The problems.
   */
  problems: readonly ApiPathError[];

  /**
   * Closes the publish dialog.
   */
  onClose: () => void;
}

/** Renders the banner. */
export function PublishProblems({ problems, onClose }: PublishProblemsProps): ReactElement | null {
  const { state, dispatch } = useBuilder();
  const goTo = useGoTo();
  const def = state.draft;
  if (!problems.length) return null;
  /** Closes, opens the tab and focuses what to fix. */
  const open = (g: ProblemGroup): void => {
    const [head, index] = g.key.split('.');
    const i = Number(index);
    onClose();
    goTo('/edit', { form: state.formId, tab: g.tab === 'build' ? null : g.tab });
    if (head === 'logic' && def.logic[i]) {
      const id = def.logic[i].id;
      focusWhenReady(() =>
        document.querySelector<HTMLElement>(`[aria-labelledby="emf-rule-${id}"] [data-testid="emforms-rule-name"]`),
      );
    } else if (head === 'fields' && def.fields[i]) {
      dispatch({ type: 'select', id: def.fields[i].id });
      focusWhenReady(() => document.querySelector<HTMLElement>('[data-testid="emforms-field-label"]'));
    }
  };
  return (
    <Banner
      variant="error"
      title={t('publish.blocked')}
      data-testid="emforms-publish-problems"
      description={
        <ul className="emf-admin-problems__list">
          {groupProblems(problems, def).map((g) => (
            <li key={g.where} className="emf-admin-problems__item">
              <span>
                <strong>{g.where}</strong> {g.messages.join(' ')}
              </span>
              <button
                type="button"
                className="emf-admin-linkbtn emf-admin-problems__open"
                onClick={() => open(g)}
                data-testid="emforms-publish-open"
              >
                {openLabel(g, def)}
              </button>
            </li>
          ))}
        </ul>
      }
    />
  );
}

export default PublishProblems;
