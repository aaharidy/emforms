/**
 * Field Mapping Table
 *
 * One row per official field: its type there, its type here, and what changes. The row marker says kept, changed
 * or not imported in text too, never by colour alone.
 */

/**
 * External Dependencies
 */
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { FieldReport } from '@/import';
import { tim } from '../i18n';

/**
 * Field Table Props
 */
export interface FieldTableProps {
  /**
   * Fields of one form, in order.
   */
  fields: FieldReport[];
}

/** Short name of an emforms type (`core/short_text` → `short text`). */
function typeName(type: string): string {
  return type.replace(/^core\//, '').replace(/_/g, ' ');
}

/** Row state from its notes. */
function stateOf(f: FieldReport): 'kept' | 'changed' | 'dropped' {
  if (!f.to) return 'dropped';
  return f.notes.length ? 'changed' : 'kept';
}

/** Renders the mapping table. */
export function FieldTable({ fields }: FieldTableProps): ReactElement {
  return (
    <table className="emf-imp-table">
      <thead>
        <tr>
          <th scope="col">{tim('imp.col.field')}</th>
          <th scope="col">{tim('imp.col.from')}</th>
          <th scope="col">{tim('imp.col.to')}</th>
          <th scope="col">{tim('imp.col.notes')}</th>
        </tr>
      </thead>
      <tbody>
        {fields.map((f) => (
          <tr key={f.name} className="emf-imp-row" data-state={stateOf(f)}>
            <th scope="row">
              <span className="emf-imp-row__label">{f.label || f.name}</span>
              {f.id ? <code className="emf-imp-code">{f.id}</code> : null}
            </th>
            <td data-label={tim('imp.col.from')}>{f.from}</td>
            <td data-label={tim('imp.col.to')}>
              {f.to ? typeName(f.to) : <span className="emf-imp-drop">{tim('imp.notMapped')}</span>}
            </td>
            <td>
              {f.notes.length ? (
                <ul className="emf-imp-notes">
                  {f.notes.map((n) => (
                    <li key={n.message} data-level={n.level}>
                      {n.message}
                    </li>
                  ))}
                </ul>
              ) : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default FieldTable;
