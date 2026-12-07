/**
 * Template Picker
 *
 * Blank + every template from core and active add-ons (the catalog route), with categories, search and a mini spine.
 */

/**
 * External Dependencies
 */
import { useQuery } from '@tanstack/react-query';
import { MagnifyingGlass, Plus } from '@phosphor-icons/react';
import { type ReactElement, useEffect, useMemo, useRef, useState } from 'react';

/**
 * Internal Dependencies
 */
import { QueryView, Segmented, SpineChip } from '@/admin/components';
import { catalog } from '@/admin/lib/api';
import { unavailableReason } from '@/admin/lib/catalog';
import { type MessageKey, t } from '@/admin/lib/i18n';
import { buildSpine } from '@/admin/lib/spine';
import { recallLabel } from '@emforms/schema/client';
import type { CatalogTemplate } from '@/routes/admin/types';

/** Value passed for a blank form. */
export const BLANK = 'blank';

/**
 * Template Picker Props
 */
export interface TemplatePickerProps {
  /**
   * Picks a template id, or `blank`.
   */
  onPick: (id: string) => void;

  /**
   * Focus the search box on open (inside the New form dialog).
   * @default false
   */
  autoFocusSearch?: boolean;
}

/** Category filter values. */
type Category = string;

/** Known category labels; unknown add-on categories show as written. */
function categoryLabel(c: string): string {
  const key = `template.category.${c}` as MessageKey;
  return ['all', 'contact', 'feedback', 'survey', 'hr', 'events', 'sales', 'other'].includes(c) ? t(key) : c;
}

/** Numbered questions of a template as plain text; recall tokens name the question they read. */
export function templateSpine(
  tpl: Pick<CatalogTemplate, 'definition'>,
): Array<{ id: string; number: string; label: string }> {
  const fields = tpl.definition.fields;
  return buildSpine(fields)
    .filter((s) => s.number && s.number !== 'H')
    .map((s) => ({ id: s.field.id, number: s.number ?? '', label: recallLabel(s.field.label, fields) }));
}

/** One template card; an item whose add-on gate is not `on` is disabled with the reason. */
function Card({ tpl, onPick }: { tpl: CatalogTemplate; onPick: (id: string) => void }): ReactElement {
  const spine = templateSpine(tpl);
  const reason = unavailableReason(tpl);
  const reasonId = `emf-tpl-reason-${tpl.id.replace(/[^a-z0-9-]/gi, '-')}`;
  return (
    <li>
      <button
        type="button"
        className="emf-admin-tpl"
        onClick={() => onPick(tpl.id)}
        disabled={reason !== null}
        aria-label={t(reason ? 'template.unavailable' : 'template.use', { label: tpl.label })}
        aria-describedby={reason ? reasonId : undefined}
        data-testid={`emforms-template-${tpl.id}`}
      >
        <span className="emf-admin-tpl__spine" aria-hidden="true">
          {spine.slice(0, 3).map((s) => (
            <span key={s.id} className="emf-admin-tpl__line">
              <SpineChip label={s.number} />
              <span className="emf-admin-tpl__q">{s.label}</span>
            </span>
          ))}
          {spine.length > 3 ? (
            <span className="emf-admin-tpl__line emf-admin-tpl__more">
              {t('template.more', { count: spine.length - 3 })}
            </span>
          ) : null}
        </span>
        <span className="emf-admin-tpl__name">{tpl.label}</span>
        <span className="emf-admin-tpl__desc" title={tpl.description}>
          {tpl.description}
        </span>
        <span className="emf-admin-tpl__meta">
          {t('template.meta', { count: spine.length, mode: t(`common.mode.${tpl.definition.display.mode}`) })}
        </span>
        {reason ? (
          <span id={reasonId} className="emf-admin-tpl__reason">
            {reason}
          </span>
        ) : null}
      </button>
    </li>
  );
}

/** Renders the picker. */
export function TemplatePicker({ onPick, autoFocusSearch = false }: TemplatePickerProps): ReactElement {
  const query = useQuery({ queryKey: ['emforms', 'catalog'], queryFn: catalog, staleTime: 300_000 });
  const [category, setCategory] = useState<Category>('all');
  const [search, setSearch] = useState('');
  const templates = query.data?.templates ?? [];
  const searchRef = useRef<HTMLInputElement>(null);
  // after the dialog's own opening focus (so Esc still returns focus to the opener), move to the search box
  useEffect(() => {
    if (!autoFocusSearch) return;
    const id = requestAnimationFrame(() => searchRef.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [autoFocusSearch]);
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter(
      (tpl) =>
        (category === 'all' || tpl.category === category) &&
        (!q || `${tpl.label} ${tpl.description}`.toLowerCase().includes(q)),
    );
  }, [templates, category, search]);
  const categories = ['all', ...new Set(templates.map((tpl) => tpl.category))] as Category[];
  return (
    <div className="emf-admin-picker">
      <div className="emf-admin-picker__tools">
        <label className="emf-admin-search">
          <MagnifyingGlass size={16} aria-hidden="true" />
          <span className="emf-admin-sr">{t('template.search')}</span>
          <input
            type="search"
            className="emf-admin-input"
            placeholder={t('template.search')}
            value={search}
            ref={searchRef}
            onChange={(e) => setSearch(e.currentTarget.value)}
            onKeyDown={(e) => {
              const first = shown.find((tpl) => !unavailableReason(tpl));
              if (e.key === 'Enter' && search.trim() && first) {
                e.preventDefault();
                onPick(first.id);
              }
            }}
          />
        </label>
        <Segmented
          small
          label={t('template.categories')}
          value={category}
          onChange={setCategory}
          options={categories.map((c) => ({ value: c, label: categoryLabel(c) }))}
        />
      </div>
      <QueryView query={query}>
        {() => (
          <div className="emf-admin-picker__scroll">
            <ul className="emf-admin-tpl-grid">
              <li>
                <button
                  type="button"
                  className="emf-admin-tpl emf-admin-tpl--blank"
                  onClick={() => onPick(BLANK)}
                  data-testid="emforms-template-blank"
                >
                  <span className="emf-admin-tpl__plus" aria-hidden="true">
                    <Plus size={20} />
                  </span>
                  <span className="emf-admin-tpl__name">{t('template.blank')}</span>
                  <span className="emf-admin-tpl__desc">{t('template.blank.desc')}</span>
                </button>
              </li>
              {shown.map((tpl) => (
                <Card key={tpl.id} tpl={tpl} onPick={onPick} />
              ))}
              {!shown.length ? <li className="emf-admin-muted">{t('template.noMatch')}</li> : null}
            </ul>
          </div>
        )}
      </QueryView>
    </div>
  );
}

export default TemplatePicker;
