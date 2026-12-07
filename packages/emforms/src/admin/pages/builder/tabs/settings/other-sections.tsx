/**
 * Autoresponder, Spam Protection and Data Retention sections.
 */

/**
 * External Dependencies
 */
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { NumberControl, SelectControl, SwitchControl, TextControl } from '@/admin/builder/controls';
import { useTurnstileReady } from '@/admin/hooks';
import { t } from '@/admin/lib/i18n';
import { spineNumbers } from '@/admin/lib/spine';
import { useBuilder } from '../../context';
import { questionOption } from '../../question-label';

/** Autoresponder to the visitor. */
export function AutoresponderSection(): ReactElement {
  const { state, dispatch, readOnly } = useBuilder();
  const auto = state.settings.autoresponder;
  const emails = state.draft.fields.filter((f) => f.type === 'core/email');
  const numbers = spineNumbers(state.draft.fields);
  return (
    <section className="emf-admin-stack" aria-labelledby="emf-auto-h">
      <div>
        <h2 id="emf-auto-h" className="emf-admin-h2">
          {t('formset.auto')}
        </h2>
        <p className="emf-admin-muted">{t('formset.auto.desc')}</p>
      </div>
      {emails.length === 0 ? <p className="emf-admin-help">{t('formset.auto.needEmail')}</p> : null}
      <SwitchControl
        label={t('formset.auto.on')}
        checked={Boolean(auto)}
        disabled={readOnly || emails.length === 0}
        onChange={(on) =>
          dispatch({
            type: 'setFormSettings',
            patch: {
              autoresponder: on
                ? { toField: emails[0]?.id ?? '', subject: `Thanks: ${state.title}`, body: 'We got your answers.' }
                : undefined,
            },
          })
        }
      />
      {auto ? (
        <div className="emf-admin-card emf-admin-card--pad emf-admin-stack">
          <SelectControl
            label={t('formset.auto.to')}
            value={auto.toField}
            disabled={readOnly}
            options={emails.map((f) => ({ value: f.id, label: questionOption(f, numbers) }))}
            onChange={(toField) =>
              dispatch({ type: 'setFormSettings', patch: { autoresponder: { ...auto, toField } } })
            }
          />
          <TextControl
            label={t('formset.auto.subject')}
            value={auto.subject}
            disabled={readOnly}
            onChange={(subject) =>
              dispatch({ type: 'setFormSettings', patch: { autoresponder: { ...auto, subject } }, key: 'auto:subject' })
            }
          />
          <TextControl
            multiline
            label={t('formset.auto.body')}
            value={auto.body}
            disabled={readOnly}
            onChange={(body) =>
              dispatch({ type: 'setFormSettings', patch: { autoresponder: { ...auto, body } }, key: 'auto:body' })
            }
          />
        </div>
      ) : null}
    </section>
  );
}

/** Spam layers of this form. */
export function SpamSection(): ReactElement {
  const { state, dispatch, readOnly } = useBuilder();
  // say "Keys are set" when they are, instead of asking for keys that exist (V3-38)
  const turnstileReady = useTurnstileReady();
  const spam = state.settings.spam;
  /** Patches the spam settings. */
  const set = (patch: Partial<typeof spam>, key?: string): void =>
    dispatch({ type: 'setFormSettings', patch: { spam: { ...spam, ...patch } }, ...(key ? { key } : {}) });
  return (
    <section className="emf-admin-stack" aria-labelledby="emf-spam-h">
      <div>
        <h2 id="emf-spam-h" className="emf-admin-h2">
          {t('formset.spam')}
        </h2>
        <p className="emf-admin-muted">{t('formset.spam.desc')}</p>
      </div>
      <SwitchControl
        label={t('formset.spam.honeypot')}
        help={t('settings.honeypot.help')}
        checked={spam.honeypot}
        disabled={readOnly}
        onChange={(honeypot) => set({ honeypot })}
      />
      <SwitchControl
        label={t('formset.spam.turnstile')}
        help={t(turnstileReady ? 'formset.spam.turnstile.ready' : 'formset.spam.turnstile.help')}
        checked={spam.turnstile}
        disabled={readOnly}
        onChange={(turnstile) => set({ turnstile })}
      />
      <NumberControl
        label={t('formset.spam.minFill')}
        value={spam.minFillMs / 1000}
        min={0}
        max={60}
        step={0.5}
        disabled={readOnly}
        onChange={(v) => set({ minFillMs: Math.round((v ?? 0) * 1000) }, 'minFill')}
      />
    </section>
  );
}

/** Retention of this form's entries. */
export function RetentionSection(): ReactElement {
  const { state, dispatch, readOnly } = useBuilder();
  const days = state.settings.retentionDays;
  return (
    <section className="emf-admin-stack" aria-labelledby="emf-ret-h">
      <div>
        <h2 id="emf-ret-h" className="emf-admin-h2">
          {t('formset.retention')}
        </h2>
        <p className="emf-admin-muted">{t('formset.retention.desc')}</p>
      </div>
      <SwitchControl
        label={t('formset.retention.forever')}
        checked={days === null}
        disabled={readOnly}
        onChange={(forever) => dispatch({ type: 'setFormSettings', patch: { retentionDays: forever ? null : 365 } })}
      />
      {days !== null ? (
        <NumberControl
          label={t('formset.retention.days')}
          value={days}
          min={1}
          max={3650}
          disabled={readOnly}
          onChange={(v) => dispatch({ type: 'setFormSettings', patch: { retentionDays: v ?? 365 }, key: 'retention' })}
        />
      ) : null}
    </section>
  );
}
