/**
 * Palette List
 *
 * Search plus question types in four groups (text and contact, choice, opinion, layout and data). Used by the
 * "Add question" popover and by the first-run pane of a blank form.
 */

/**
 * External Dependencies
 */
import { MagnifyingGlass } from '@phosphor-icons/react';
import { type KeyboardEvent, type ReactElement, useId, useMemo, useState } from 'react';

/**
 * Internal Dependencies
 */
import type { FieldTypeId } from '@emforms/schema';
import { type FieldUi, searchTypes, typeName } from '@/admin/builder/fields';
import { type MessageKey, t } from '@/admin/lib/i18n';

/** Palette groups in order; types not listed (add-ons) fall into the last group. */
export const PALETTE_GROUPS: ReadonlyArray<{ id: string; label: MessageKey; types: readonly string[] }> = [
  {
    id: 'text',
    label: 'palette.group.text',
    types: ['core/short_text', 'core/long_text', 'core/email', 'core/phone', 'core/url', 'core/number', 'core/date'],
  },
  { id: 'choice', label: 'palette.group.choice', types: ['core/choice', 'core/yes_no', 'core/consent'] },
  { id: 'opinion', label: 'palette.group.opinion', types: ['core/rating', 'core/nps', 'core/scale'] },
  {
    id: 'layout',
    label: 'palette.group.layout',
    types: ['core/statement', 'core/page_break', 'core/hidden', 'core/file'],
  },
];

/** Splits matching types into the palette groups (empty groups dropped). */
export function groupTypes(types: readonly FieldUi[]): Array<{ id: string; label: MessageKey; items: FieldUi[] }> {
  const last = PALETTE_GROUPS.length - 1;
  const out = PALETTE_GROUPS.map((g) => ({ id: g.id, label: g.label, items: [] as FieldUi[] }));
  for (const u of types) {
    const i = PALETTE_GROUPS.findIndex((g) => g.types.includes(u.type));
    out[i < 0 ? last : i]?.items.push(u);
  }
  return out.filter((g) => g.items.length);
}

/** Short name shown in the palette (NPS gets its compact name). */
export function paletteName(type: FieldTypeId): string {
  return type === 'core/nps' ? t('palette.nps') : typeName(type);
}

/**
 * Palette List Props
 */
export interface PaletteListProps {
  /**
   * Adds a question of this type.
   */
  onAdd: (type: FieldTypeId) => void;

  /**
   * Line under the search ("Adds after 04").
   */
  where?: string;

  /**
   * Focus the search on mount.
   * @default true
   */
  autoFocus?: boolean;
}

/** Renders the search and the grouped type buttons. */
export function PaletteList({ onAdd, where, autoFocus = true }: PaletteListProps): ReactElement {
  const [query, setQuery] = useState('');
  const hintId = useId();
  const types = useMemo(() => searchTypes(query), [query]);
  const groups = useMemo(() => groupTypes(types), [types]);
  /** Enter adds the first match. */
  const onKey = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter' && types[0]) {
      e.preventDefault();
      onAdd(types[0].type);
    }
  };
  return (
    <div className="emf-admin-palette" data-testid="emforms-palette">
      <label className="emf-admin-search emf-admin-palette__search">
        <MagnifyingGlass size={16} aria-hidden="true" />
        <span className="emf-admin-sr">{t('palette.search')}</span>
        <input
          type="search"
          className="emf-admin-input"
          placeholder={t('palette.placeholder')}
          value={query}
          // biome-ignore lint/a11y/noAutofocus: the palette opens to type a search
          autoFocus={autoFocus}
          aria-describedby={hintId}
          onChange={(e) => setQuery(e.currentTarget.value)}
          onKeyDown={onKey}
          data-testid="emforms-palette-search"
        />
      </label>
      <p id={hintId} className="emf-admin-help">
        {where ?? t('palette.hint')}
      </p>
      {groups.map((g) => (
        <section key={g.id} className="emf-admin-palette__group" aria-labelledby={`${hintId}-${g.id}`}>
          <h3 id={`${hintId}-${g.id}`} className="emf-admin-palette__head">
            {t(g.label)}
          </h3>
          <ul className="emf-admin-palette__list">
            {g.items.map((u) => (
              <li key={u.type}>
                <button
                  type="button"
                  className="emf-admin-palette__item"
                  onClick={() => onAdd(u.type)}
                  aria-label={t('palette.add', { type: typeName(u.type) })}
                  data-testid={`emforms-palette-${u.type}`}
                >
                  <u.icon size={18} aria-hidden="true" />
                  <span>{paletteName(u.type)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!types.length ? <p className="emf-admin-muted">{t('palette.noMatch')}</p> : null}
    </div>
  );
}

export default PaletteList;
