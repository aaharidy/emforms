/**
 * Form Card
 *
 * One official form in the dry-run report: pick it, see where it lands, what does not come over, and every field.
 */

/**
 * External Dependencies
 */
import { Checkbox } from '@cloudflare/kumo';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { FormReport, ImportNote } from '@/import';
import { tim } from '../i18n';
import { FieldTable } from './field-table';

/**
 * Form Card Props
 */
export interface FormCardProps {
  /**
   * The form's report.
   */
  report: FormReport;

  /**
   * Picked for import.
   */
  selected: boolean;

  /**
   * Picks or unpicks the form.
   */
  onSelect: (selected: boolean) => void;

  /**
   * No changes while an import runs.
   * @default false
   */
  disabled?: boolean;
}

/** One group of form-level notes. */
function NoteList({ title, notes }: { title: string; notes: ImportNote[] }): ReactElement | null {
  if (!notes.length) return null;
  return (
    <div className="emf-imp-group">
      <h4 className="emf-imp-group__title">{title}</h4>
      <ul className="emf-imp-notes">
        {notes.map((n) => (
          <li key={`${n.about}:${n.message}`} data-level={n.level}>
            {n.message}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Renders one form. */
export function FormCard({ report, selected, onSelect, disabled = false }: FormCardProps): ReactElement {
  const dropped = report.notes.filter((n) => n.level === 'drop');
  const changed = report.notes.filter((n) => n.level === 'info');
  return (
    <article className="emf-imp-card" data-ok={report.ok} data-testid="emforms-import-form">
      <header className="emf-imp-card__head">
        <Checkbox
          label={tim('imp.select', { name: report.name })}
          checked={selected}
          disabled={disabled || !report.ok}
          onCheckedChange={(v) => onSelect(v === true)}
        />
        <p className="emf-imp-meta">
          <span>{tim('imp.slug', { slug: report.slug })}</span>
          <span>{tim('imp.entries', { count: report.entries })}</span>
          {report.importedAs ? <span className="emf-imp-tag">{tim('imp.before')}</span> : null}
          {report.ok ? null : (
            <span className="emf-imp-tag" data-tone="danger">
              {tim('imp.blocked')}
            </span>
          )}
        </p>
      </header>
      <NoteList title={tim('imp.notes.dropped')} notes={dropped} />
      <NoteList title={tim('imp.notes.changed')} notes={changed} />
      <details className="emf-imp-details">
        <summary>{tim('imp.fields', { count: report.fields.length })}</summary>
        <FieldTable fields={report.fields} />
      </details>
    </article>
  );
}

export default FormCard;
