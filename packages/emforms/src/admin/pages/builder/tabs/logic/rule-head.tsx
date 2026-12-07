/**
 * Rule Head
 *
 * "Rule N", the rule's name, Not finished / Off badges, the on/off switch, the menu (move, duplicate) and delete.
 */

/**
 * External Dependencies
 */
import { Button, DropdownMenu, Switch } from '@cloudflare/kumo';
import { DotsThree, Trash } from '@phosphor-icons/react';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { LogicRule } from '@emforms/schema';
import { t } from '@/admin/lib/i18n';

/**
 * Rule Head Props
 */
export interface RuleHeadProps {
  /**
   * The rule.
   */
  rule: LogicRule;

  /**
   * Position (0-based).
   */
  index: number;

  /**
   * Number of rules.
   */
  total: number;

  /**
   * The rule is on and not finished.
   */
  unfinished: boolean;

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
   * Moves the rule one place up (-1) or down (1).
   */
  onMove?: (step: -1 | 1) => void;

  /**
   * Adds a copy under it.
   */
  onDuplicate?: () => void;
}

/** Renders the head row of a rule card. */
export function RuleHead({
  rule,
  index,
  total,
  unfinished,
  readOnly,
  onChange,
  onRemove,
  onMove,
  onDuplicate,
}: RuleHeadProps): ReactElement {
  const n = index + 1;
  const on = rule.enabled !== false;
  return (
    <header className="emf-admin-rule__head" data-off={on ? undefined : true}>
      <h3 id={`emf-rule-${rule.id}`} className="emf-admin-rule__title">
        {t('logic.rule', { n })}
      </h3>
      <input
        className="emf-admin-input emf-admin-rule__name"
        aria-label={t('logic.name', { n })}
        placeholder={t('logic.name.placeholder')}
        value={rule.name ?? ''}
        maxLength={80}
        disabled={readOnly}
        data-testid="emforms-rule-name"
        onChange={(e) => {
          const { name: _old, ...rest } = rule;
          const name = e.currentTarget.value;
          onChange(name.trim() ? { ...rest, name } : rest);
        }}
      />
      {unfinished ? <span className="emf-admin-badge emf-admin-badge--warn">{t('logic.unfinished')}</span> : null}
      {!on ? <span className="emf-admin-badge">{t('logic.off')}</span> : null}
      <span className="emf-admin-rule__tools">
        <Switch
          label={<span className="emf-admin-sr">{t('logic.on', { n })}</span>}
          aria-label={t('logic.on', { n })}
          checked={on}
          disabled={readOnly}
          onCheckedChange={(v: boolean) => {
            const { enabled: _old, ...rest } = rule;
            onChange(v ? rest : { ...rest, enabled: false });
          }}
          data-testid="emforms-rule-switch"
        />
        {!readOnly && (onMove || onDuplicate) ? (
          <DropdownMenu>
            <DropdownMenu.Trigger
              render={
                <Button variant="ghost" size="base" shape="square" aria-label={t('logic.more', { n })}>
                  <DotsThree size={16} aria-hidden="true" />
                </Button>
              }
            />
            <DropdownMenu.Content>
              <DropdownMenu.Item disabled={index === 0} onClick={() => onMove?.(-1)}>
                {t('logic.moveUp')}
              </DropdownMenu.Item>
              <DropdownMenu.Item disabled={index >= total - 1} onClick={() => onMove?.(1)}>
                {t('logic.moveDown')}
              </DropdownMenu.Item>
              <DropdownMenu.Item onClick={() => onDuplicate?.()}>{t('logic.duplicate')}</DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu>
        ) : null}
        {!readOnly ? (
          <Button variant="ghost" size="base" shape="square" aria-label={t('logic.remove', { n })} onClick={onRemove}>
            <Trash size={16} aria-hidden="true" />
          </Button>
        ) : null}
      </span>
    </header>
  );
}

export default RuleHead;
