/**
 * Entry Body
 *
 * Answers on the spine (as text through `answerToText`), files, details, consent and deliveries.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { Check, Copy } from '@phosphor-icons/react';
import { type ReactElement, useState } from 'react';

/**
 * Internal Dependencies
 */
import { recallLabel } from '@emforms/schema/client';
import { useSlotItems } from '@/admin/hooks';
import { formatDateTime, formatNumber } from '@/admin/lib/format';
import { type MessageKey, t } from '@/admin/lib/i18n';
import type { EntryDetail } from '@/routes/admin/types';
import { SpineAnswers } from './answers';
import { EntryDeliveries } from './deliveries';
import { FileList } from './file-list';

/**
 * Entry Body Props
 */
export interface EntryBodyProps {
  /**
   * The loaded entry.
   */
  detail: EntryDetail;
}

/** A definition list row. */
function Row({ term, value }: { term: string; value: string | number | undefined }): ReactElement | null {
  if (value === undefined || value === '') return null;
  return (
    <div className="emf-admin-dl__row">
      <dt>{term}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/** The entry id, small and last, with a copy button. */
function EntryId({ id }: { id: string }): ReactElement {
  const [copied, setCopied] = useState(false);
  return (
    <p className="emf-admin-entry-id">
      <span className="emf-admin-sr">{t('drawer.id')}</span>
      <code>{id}</code>
      <Button
        variant="ghost"
        shape="square"
        aria-label={t('drawer.copyId')}
        title={t('drawer.copyId')}
        onClick={() => {
          void navigator.clipboard?.writeText(id).then(() => setCopied(true));
        }}
      >
        {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      </Button>
    </p>
  );
}

/** Renders the body. */
export function EntryBody({ detail }: EntryBodyProps): ReactElement {
  const { entry, definition } = detail;
  const sections = useSlotItems('entrySections');
  const meta = entry.meta;
  return (
    <div className="emf-admin-stack">
      <SpineAnswers fields={definition.fields} answers={entry.answers} />
      {entry.files.length ? <FileList entryId={detail.id} files={entry.files} /> : null}
      <section aria-labelledby="emf-drawer-details">
        <h3 id="emf-drawer-details" className="emf-admin-section-label">
          {t('drawer.details')}
        </h3>
        <dl className="emf-admin-dl">
          <Row term={t('drawer.submitted')} value={formatDateTime(entry.createdAt)} />
          <Row term={t('drawer.version')} value={entry.formRev} />
          <Row
            term={t('drawer.duration')}
            value={
              meta.durationMs
                ? t('drawer.durationValue', { seconds: formatNumber(Math.round(meta.durationMs / 1000)) })
                : undefined
            }
          />
          <Row term={t('drawer.device')} value={meta.device ? t(`drawer.device.${meta.device}`) : undefined} />
          <Row term={t('drawer.country')} value={meta.country} />
          <Row
            term={t('drawer.source')}
            value={meta.source ? t(`drawer.source.${meta.source}` as MessageKey) : undefined}
          />
        </dl>
      </section>
      {entry.consents.length ? (
        <section aria-labelledby="emf-drawer-consent">
          <h3 id="emf-drawer-consent" className="emf-admin-section-label">
            {t('drawer.consent')}
          </h3>
          <ul className="emf-admin-list">
            {entry.consents.map((c) => (
              <li key={c.fieldId} className="emf-admin-list__row">
                {recallLabel(definition.fields.find((f) => f.id === c.fieldId)?.label ?? c.fieldId, definition.fields)}
                <span className="emf-admin-muted">{t('drawer.consent.at', { when: formatDateTime(c.at) })}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <section aria-labelledby="emf-drawer-dlv">
        <h3 id="emf-drawer-dlv" className="emf-admin-section-label">
          {t('drawer.deliveries')}
        </h3>
        <EntryDeliveries entryId={detail.id} deliveries={detail.deliveries} />
      </section>
      {sections.map((s) => (
        <s.component key={s.id} entryId={detail.id} formId={entry.formId} />
      ))}
      <EntryId id={detail.id} />
    </div>
  );
}

export default EntryBody;
