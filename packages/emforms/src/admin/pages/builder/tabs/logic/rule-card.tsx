/**
 * Rule Card
 *
 * One rule as a sentence: (After [question]) When [conditions] Then [actions]. A name, an on/off switch and a menu
 * (move, duplicate) in the head. Unfinished rules say so inline.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { Plus } from '@phosphor-icons/react';
import { type ReactElement, useRef } from 'react';

/**
 * Internal Dependencies
 */
import type { CheckIssue, Comparison, Condition, Field, FormDefinition, LogicAction, LogicRule } from '@emforms/schema';
import { Segmented } from '@/admin/components';
import { rescueFocus } from '@/admin/lib/focus';
import { t } from '@/admin/lib/i18n';
import { answerFields } from '@/admin/lib/spine';
import { ActionRow } from './action-row';
import { AtRow } from './at-row';
import { ConditionRow } from './condition-row';
import { issueSlot, issueText } from './issue-text';
import { RuleHead } from './rule-head';
import { type ActionKind, toGroup } from './rule-model';
import { questionOption } from '../../question-label';

/**
 * Rule Card Props
 */
export interface RuleCardProps {
  /**
   * The rule.
   */
  rule: LogicRule;

  /**
   * Position (0-based).
   */
  index: number;

  /**
   * The draft.
   */
  def: FormDefinition;

  /**
   * Spine numbers.
   */
  numbers: ReadonlyMap<string, string>;

  /**
   * Live issues of this rule.
   */
  issues: readonly CheckIssue[];

  /**
   * Read-only.
   */
  readOnly: boolean;

  /**
   * Replaces the rule.
   */
  onChange: (rule: LogicRule) => void;

  /**
   * Deletes the rule.
   */
  onRemove: () => void;

  /**
   * Just added and not left yet: problems wait until focus leaves the card (or publish).
   * @default false
   */
  quiet?: boolean;

  /**
   * Focus left the card.
   */
  onSettle?: () => void;

  /**
   * Number of rules (for the move items).
   * @default 1
   */
  total?: number;

  /**
   * Moves the rule one place up (-1) or down (1).
   */
  onMove?: (step: -1 | 1) => void;

  /**
   * Adds a copy under it.
   */
  onDuplicate?: () => void;
}

/** Renders one rule. */
export function RuleCard({
  rule,
  index,
  def,
  numbers,
  issues,
  readOnly,
  onChange,
  onRemove,
  quiet = false,
  onSettle,
  total = 1,
  onMove,
  onDuplicate,
}: RuleCardProps): ReactElement {
  const on = rule.enabled !== false;
  const blocking = issues.filter((i) => i.level !== 'warning');
  /** Message for one control (`at`, `when:0`, `then:1`), or null. */
  const errorAt = (slot: string): string | null => {
    if (quiet) return null;
    const hit = blocking.find((i) => issueSlot(i) === slot);
    return hit ? issueText(hit, def) : null;
  };
  const ruleLevel = quiet ? [] : blocking.filter((i) => issueSlot(i) === 'rule');
  const endingOnly = rule.then.every((a) => 'ending' in a);
  const group = toGroup(rule.when);
  const usesAt = rule.then.some((a) => 'jump' in a || 'ending' in a);
  const answerable = answerFields(def.fields);
  const atIndex = rule.at ? def.fields.findIndex((f) => f.id === rule.at) : -1;
  const sources = usesAt && atIndex >= 0 ? answerable.filter((f) => def.fields.indexOf(f) <= atIndex) : answerable;
  const unfinished = on && blocking.length > 0;
  /** Writes the condition list back. */
  const setItems = (items: Condition[], mode = group.mode): void =>
    onChange({ ...rule, when: mode === 'all' ? { all: items } : { any: items } });
  /** Writes the action list back (drops `at` when no action needs it). */
  const setThen = (then: LogicAction[]): void => {
    const needsAt = then.some((a) => 'jump' in a || 'ending' in a);
    const { at, ...rest } = rule;
    onChange(needsAt ? { ...rest, then, ...(at ? { at } : {}) } : { ...rest, then });
  };
  /** Targets for an action kind. */
  const targets = (kind: ActionKind): Array<{ value: string; label: string }> => {
    if (kind === 'ending') return def.endings.map((e, i) => ({ value: e.id, label: `E${i + 1} · ${e.title}` }));
    const list: Field[] =
      kind === 'jump'
        ? def.fields.slice(atIndex + 1).filter((f) => f.type !== 'core/page_break')
        : def.fields.filter((f) => f.type !== 'core/page_break');
    const out = list.map((f) => ({ value: f.id, label: questionOption(f, numbers, 'H') }));
    return kind === 'jump' ? [...out, { value: 'end', label: t('logic.end') }] : out;
  };
  const newCond: Comparison = { op: 'filled', left: { field: '' } };
  const card = useRef<HTMLElement>(null);
  /** The card's Add condition / Add action button (focus target after a removal). */
  const addButton = (kind: 'cond' | 'action'): HTMLElement | null | undefined =>
    card.current?.querySelector<HTMLElement>(`[data-emf-add="${kind}"]`);
  return (
    <article
      ref={card}
      className="emf-admin-rule"
      aria-labelledby={`emf-rule-${rule.id}`}
      data-testid="emforms-rule"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onSettle?.();
      }}
    >
      <RuleHead
        rule={rule}
        index={index}
        total={total}
        unfinished={unfinished}
        readOnly={readOnly}
        onChange={onChange}
        onRemove={onRemove}
        {...(onMove ? { onMove } : {})}
        {...(onDuplicate ? { onDuplicate } : {})}
      />
      {!on ? <p className="emf-admin-help">{t('logic.off.help')}</p> : null}
      {unfinished ? <p className="emf-admin-help">{t('logic.unfinished.help')}</p> : null}
      {ruleLevel.length ? (
        <ul className="emf-admin-issues" aria-label={t('logic.unfinished')}>
          {ruleLevel.map((i) => (
            <li key={`${i.code}:${i.path.join('.')}`} className="emf-admin-error-text">
              {issueText(i, def)}
            </li>
          ))}
        </ul>
      ) : null}
      {usesAt ? (
        <AtRow
          rule={rule}
          endingOnly={endingOnly}
          fields={answerable}
          numbers={numbers}
          readOnly={readOnly}
          error={errorAt('at')}
          onChange={onChange}
        />
      ) : null}
      <div className="emf-admin-rule__row">
        <span className="emf-admin-rule__key">{t('logic.when')}</span>
        <div className="emf-admin-stack-sm">
          {group.items.length > 1 ? (
            <Segmented
              small
              label={t('logic.match')}
              value={group.mode}
              onChange={(m) => setItems(group.items, m)}
              options={[
                { value: 'all', label: t('logic.match.all') },
                { value: 'any', label: t('logic.match.any') },
              ]}
            />
          ) : null}
          {group.items.map((c, i) =>
            'op' in c ? (
              <ConditionRow
                // biome-ignore lint/suspicious/noArrayIndexKey: conditions have no ids; edits replace the whole list
                key={i}
                n={i + 1}
                value={c}
                fields={sources}
                numbers={numbers}
                readOnly={readOnly}
                error={errorAt(`when:${i}`)}
                onChange={(next) => setItems(group.items.map((x, j) => (j === i ? next : x)))}
                onRemove={
                  group.items.length > 1
                    ? () => {
                        setItems(group.items.filter((_, j) => j !== i));
                        rescueFocus(() => addButton('cond'));
                      }
                    : null
                }
              />
            ) : (
              // biome-ignore lint/suspicious/noArrayIndexKey: conditions have no ids
              <p key={i} className="emf-admin-muted">
                {JSON.stringify(c)}
              </p>
            ),
          )}
          {!readOnly ? (
            <Button
              variant="ghost"
              size="base"
              icon={<Plus size={14} aria-hidden="true" />}
              onClick={() => setItems([...group.items, newCond])}
              data-emf-add="cond"
            >
              {t('logic.addCondition')}
            </Button>
          ) : null}
        </div>
      </div>
      <div className="emf-admin-rule__row">
        <span className="emf-admin-rule__key">{t('logic.then')}</span>
        <div className="emf-admin-stack-sm">
          {rule.then.map((a, i) => (
            <ActionRow
              // biome-ignore lint/suspicious/noArrayIndexKey: actions have no ids; edits replace the whole list
              key={i}
              action={a}
              index={i}
              targets={targets}
              numbers={numbers}
              readOnly={readOnly}
              error={errorAt(`then:${i}`)}
              onChange={(next) => setThen(rule.then.map((x, j) => (j === i ? next : x)))}
              onRemove={
                rule.then.length > 1
                  ? () => {
                      setThen(rule.then.filter((_, j) => j !== i));
                      rescueFocus(() => addButton('action'));
                    }
                  : null
              }
            />
          ))}
          {!readOnly ? (
            <Button
              variant="ghost"
              size="base"
              icon={<Plus size={14} aria-hidden="true" />}
              onClick={() => setThen([...rule.then, { show: '' }])}
              data-emf-add="action"
            >
              {t('logic.addAction')}
            </Button>
          ) : null}
        </div>
      </div>
    </article>
  );
}

export default RuleCard;
