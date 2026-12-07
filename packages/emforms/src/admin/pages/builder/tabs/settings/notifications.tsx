/**
 * Notifications
 *
 * Emails to the team per new entry: recipients, subject (recall), reply-to from an email question, answers on/off.
 */

/**
 * EmDash / Astro Dependencies
 */
import { useCurrentUser } from '@emdash-cms/admin';

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { EnvelopeSimple, Plus, Trash } from '@phosphor-icons/react';
import { type ReactElement, useState } from 'react';

/**
 * Internal Dependencies
 */
import type { NotifyRule } from '@emforms/schema';
import { SelectControl, SwitchControl, TextControl } from '@/admin/builder/controls';
import { EmptyState, Section } from '@/admin/components';
import { holdFocus, rescueFocus } from '@/admin/lib/focus';
import { t } from '@/admin/lib/i18n';
import { spineNumbers } from '@/admin/lib/spine';
import { useBuilder } from '../../context';
import { useRoutingLock } from '../../hooks/use-routing-lock';
import { NotifyTest } from './notify-test';
import { questionOption } from '../../question-label';

/** Simple address check (the server validates again). */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Splits a comma list into addresses. */
export function splitAddresses(text: string): string[] {
  return text
    .split(/[,;\s]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

/** One notification card. */
function NotifyCard({
  rule,
  n,
  onChange,
  onRemove,
}: {
  rule: NotifyRule;
  n: number;
  onChange: (r: NotifyRule) => void;
  onRemove: () => void;
}): ReactElement {
  const { state } = useBuilder();
  const readOnly = useRoutingLock().locked;
  const [to, setTo] = useState(rule.to.join(', '));
  const bad = splitAddresses(to).filter((x) => !EMAIL.test(x));
  const empty = rule.to.length === 0 && !bad.length;
  const numbers = spineNumbers(state.draft.fields);
  const emails = state.draft.fields.filter((f) => f.type === 'core/email');
  return (
    <article className="emf-admin-card" aria-labelledby={`emf-notify-${n}`}>
      <header className="emf-admin-card__head">
        <h3 id={`emf-notify-${n}`} className="emf-admin-h3">
          <EnvelopeSimple size={16} aria-hidden="true" /> {t('formset.notify.item', { n })}
        </h3>
        {!readOnly ? (
          <Button
            variant="ghost"
            size="base"
            shape="square"
            aria-label={t('formset.notify.remove', { n })}
            onClick={onRemove}
          >
            <Trash size={16} aria-hidden="true" />
          </Button>
        ) : null}
      </header>
      <div className="emf-admin-card__body emf-admin-stack">
        <TextControl
          label={t('formset.notify.to')}
          help={t('formset.notify.to.help')}
          error={
            bad.length
              ? t('formset.notify.to.invalid', { list: bad.join(', ') })
              : empty
                ? t('formset.notify.to.required')
                : null
          }
          value={to}
          disabled={readOnly}
          onChange={(v) => {
            setTo(v);
            const list = splitAddresses(v);
            if (list.every((x) => EMAIL.test(x))) onChange({ ...rule, to: list });
          }}
          testId="emforms-notify-to"
        />
        <TextControl
          label={t('formset.notify.subject')}
          value={rule.subject}
          disabled={readOnly}
          onChange={(subject) => onChange({ ...rule, subject })}
        />
        <div className="emf-admin-notify__replyto">
          <SelectControl
            label={t('formset.notify.replyTo')}
            help={t('formset.notify.replyTo.help')}
            value={rule.replyToField ?? ''}
            disabled={readOnly}
            options={[
              { value: '', label: t('formset.none') },
              ...emails.map((f) => ({ value: f.id, label: questionOption(f, numbers) })),
            ]}
            onChange={(v) => {
              const { replyToField: _old, ...rest } = rule;
              onChange(v ? { ...rest, replyToField: v } : rest);
            }}
          />
        </div>
        {/* its own row, so the switch never floats between a label and its select */}
        <SwitchControl
          label={t('formset.notify.answers')}
          help={t('formset.notify.answers.help')}
          checked={rule.includeAnswers}
          disabled={readOnly}
          onChange={(includeAnswers) => onChange({ ...rule, includeAnswers })}
        />
        {!readOnly ? <NotifyTest to={rule.to} /> : null}
      </div>
    </article>
  );
}

/** Renders the notifications section. */
export function Notifications(): ReactElement {
  const { state, dispatch, toast } = useBuilder();
  const me = useCurrentUser();
  const lock = useRoutingLock();
  const readOnly = lock.locked;
  const rules = state.settings.notify;
  /** Replaces the rule list. */
  const set = (notify: NotifyRule[], key?: string): void =>
    dispatch({ type: 'setFormSettings', patch: { notify }, ...(key ? { key } : {}) });
  /** Adds a notification to the signed-in person, so it can save at once. */
  const add = (): void => {
    const email = me.data?.email;
    set([
      ...rules,
      {
        to: email ? [email] : [],
        subject: t('formset.notify.subject.default', { title: state.title }),
        includeAnswers: true,
      },
    ]);
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('[data-testid="emforms-notify-to"]:last-of-type')?.focus(),
    );
  };
  /** Deletes one and offers Undo. */
  const remove = (i: number): void => {
    const rule = rules[i];
    if (!rule) return;
    set(rules.filter((_, j) => j !== i));
    toast?.({
      title: t('formset.notify.deleted', { n: i + 1 }),
      action: {
        label: t('toast.undo'),
        onClick: () => {
          dispatch({ type: 'setFormSettings', patch: { notify: [...rules.slice(0, i), rule, ...rules.slice(i)] } });
          holdFocus(() => document.querySelectorAll<HTMLElement>('[data-testid="emforms-notify-to"]')[i]);
        },
      },
    });
    rescueFocus(() => document.querySelector<HTMLElement>('[data-testid="emforms-add-notification"]'));
  };
  return (
    <Section
      headingId="emf-notify-h"
      title={t('formset.notify')}
      description={t('formset.notify.desc')}
      actions={
        !readOnly ? (
          <Button
            variant="secondary"
            icon={<Plus size={16} aria-hidden="true" />}
            onClick={add}
            data-testid="emforms-add-notification"
          >
            {t('formset.notify.add')}
          </Button>
        ) : null
      }
    >
      {lock.byRole ? (
        <p className="emf-admin-muted" data-testid="emforms-routing-locked">
          {t('formset.routing.locked')}
        </p>
      ) : null}
      {rules.length === 0 ? (
        <EmptyState
          title={t('formset.notify.empty')}
          body={t('formset.notify.empty.body')}
          action={
            !readOnly ? (
              <Button variant="secondary" icon={<Plus size={16} aria-hidden="true" />} onClick={add}>
                {t('formset.notify.add')}
              </Button>
            ) : undefined
          }
        />
      ) : null}
      {rules.map((rule, i) => (
        <NotifyCard
          // biome-ignore lint/suspicious/noArrayIndexKey: notification rules have no ids
          key={i}
          n={i + 1}
          rule={rule}
          onChange={(r) =>
            set(
              rules.map((x, j) => (j === i ? r : x)),
              `notify:${i}`,
            )
          }
          onRemove={() => remove(i)}
        />
      ))}
    </Section>
  );
}

export default Notifications;
