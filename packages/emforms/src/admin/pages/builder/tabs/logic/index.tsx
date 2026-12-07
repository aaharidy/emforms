/**
 * Logic Tab
 *
 * Rules as sentences on the right, the logic map with a path tester on the left.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { GitBranch, Plus } from '@phosphor-icons/react';
import { type ReactElement, useMemo, useState } from 'react';

/**
 * Internal Dependencies
 */
import type { LogicRule } from '@emforms/schema';
import { EmptyState, Section } from '@/admin/components';
import { holdFocus, rescueFocus } from '@/admin/lib/focus';
import { newRuleId } from '@/admin/lib/ids';
import { t } from '@/admin/lib/i18n';
import { spineNumbers } from '@/admin/lib/spine';
import { useBuilder } from '../../context';
import { useIssues } from '../../hooks/use-issues';
import { showUndoToast, unhiddenNote } from '../../hooks/undo-toast';
import { removeRuleDraft } from '../../state/removal';
import { LogicMap } from './logic-map';
import { RuleCard } from './rule-card';

/** Renders the Logic tab. */
export function LogicTab(): ReactElement {
  const { state, dispatch, readOnly, announce, toast } = useBuilder();
  // Rules added here and not left yet: their problems wait until focus leaves the card.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const def = state.draft;
  const issues = useIssues(def);
  const numbers = useMemo(() => spineNumbers(def.fields), [def.fields]);
  const rules = def.logic;
  /** Replaces the rule list. */
  const set = (logic: LogicRule[], key?: string): void =>
    dispatch({ type: 'setLogic', logic, ...(key ? { key } : {}) });
  /** Adds an empty rule (saved as "Not finished" until complete) and focuses its first pick. */
  const add = (): void => {
    const id = newRuleId();
    set([...rules, { id, when: { all: [{ op: 'filled', left: { field: '' } }] }, then: [{ show: '' }] }]);
    setFresh((prev) => new Set(prev).add(id));
    announce(t('logic.added', { n: rules.length + 1 }));
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLElement>(`[aria-labelledby="emf-rule-${id}"] [data-emf-pick] [data-kumo-part="trigger"]`)
        ?.focus(),
    );
  };
  /** Deletes a rule, shows questions only it could show, and offers Undo (once). */
  const remove = (i: number): void => {
    const rule = rules[i];
    if (!rule) return;
    const { unhidden } = removeRuleDraft(def, rule.id);
    dispatch({ type: 'removeRule', id: rule.id });
    showUndoToast({
      title: t('logic.deleted', { n: i + 1 }),
      ...(unhidden.length ? { description: unhiddenNote(unhidden, numbers) } : {}),
      onUndo: () => {
        dispatch({ type: 'restoreRule', rule, index: i, rehide: unhidden });
        announce(t('care.restored.rule', { n: i + 1 }));
        holdFocus(() =>
          document.querySelector<HTMLElement>(
            `[aria-labelledby="emf-rule-${rule.id}"] [data-testid="emforms-rule-name"]`,
          ),
        );
      },
    });
    rescueFocus(() => document.querySelector<HTMLElement>('[data-testid="emforms-add-rule"]'));
  };
  /** Moves rule `i` one place and keeps focus on its menu button. */
  const move = (i: number, step: -1 | 1): void => {
    const j = i + step;
    const rule = rules[i];
    const other = rules[j];
    if (!rule || !other) return;
    const next = [...rules];
    next[i] = other;
    next[j] = rule;
    set(next);
    announce(t('logic.moved', { n: j + 1 }));
    rescueFocus(() =>
      document.querySelector<HTMLElement>(`[aria-labelledby="emf-rule-${rule.id}"] [data-testid="emforms-rule-name"]`),
    );
  };
  /** Adds a copy of rule `i` under it. */
  const duplicate = (i: number): void => {
    const rule = rules[i];
    if (!rule) return;
    const copy: LogicRule = { ...structuredClone(rule), id: newRuleId() };
    set([...rules.slice(0, i + 1), copy, ...rules.slice(i + 1)]);
    toast?.({ title: t('logic.duplicated', { n: i + 1 }) });
  };
  return (
    <div className="emf-admin-logic-wrap">
      <div className="emf-admin-logic">
        <LogicMap def={def} />
        <Section
          className="emf-admin-logic__rules"
          headingId="emf-rules-h"
          title={t('logic.title')}
          description={t('logic.desc')}
          actions={
            !readOnly ? (
              <Button
                variant="secondary"
                icon={<Plus size={16} aria-hidden="true" />}
                onClick={add}
                data-testid="emforms-add-rule"
              >
                {t('logic.add')}
              </Button>
            ) : null
          }
        >
          {rules.length === 0 ? (
            <EmptyState
              icon={<GitBranch size={24} aria-hidden="true" />}
              title={t('logic.empty.title')}
              body={t('logic.empty.body')}
            />
          ) : (
            rules.map((rule, i) => (
              <RuleCard
                key={rule.id}
                rule={rule}
                index={i}
                def={def}
                numbers={numbers}
                issues={issues.get(`logic.${i}`) ?? []}
                readOnly={readOnly}
                quiet={fresh.has(rule.id)}
                onSettle={() =>
                  setFresh((prev) => {
                    if (!prev.has(rule.id)) return prev;
                    const next = new Set(prev);
                    next.delete(rule.id);
                    return next;
                  })
                }
                onChange={(next) =>
                  set(
                    rules.map((r, j) => (j === i ? next : r)),
                    `rule:${rule.id}`,
                  )
                }
                onRemove={() => remove(i)}
                total={rules.length}
                onMove={(step) => move(i, step)}
                onDuplicate={() => duplicate(i)}
              />
            ))
          )}
        </Section>
      </div>
    </div>
  );
}

export default LogicTab;
