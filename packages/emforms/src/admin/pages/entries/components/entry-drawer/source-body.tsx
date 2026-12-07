/**
 * Source Row Body
 *
 * Drawer body of a row an add-on inbox source added: its answers and the add-on's own sections.
 * No status, star, files or deliveries: it is not an entry.
 */

/**
 * External Dependencies
 */
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { useSlotItems } from '@/admin/hooks';
import type { SourceEntryDetail } from '@/routes/admin/types';
import { SpineAnswers } from './answers';

/**
 * Source Body Props
 */
export interface SourceBodyProps {
  /**
   * The loaded row.
   */
  detail: SourceEntryDetail;
}

/** Renders the body. */
export function SourceBody({ detail }: SourceBodyProps): ReactElement {
  const sections = useSlotItems('entrySections');
  return (
    <div className="emf-admin-stack">
      <SpineAnswers fields={detail.definition.fields} answers={detail.answers} />
      {sections.map((s) => (
        <s.component key={s.id} entryId={detail.id} formId={detail.formId} source={detail.source.id} />
      ))}
    </div>
  );
}

export default SourceBody;
