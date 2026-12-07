/**
 * Entry Drawer
 *
 * Portaled to `document.body`: modal side panel with focus trap, Esc to close, focus returned to the opener.
 * Rows from add-on inbox sources load through `entries/source-get` and show no entry actions.
 * Keys: j/k next and previous, s star, e or # trash, Esc close.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { CaretLeft, CaretRight, Star, X } from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { type KeyboardEvent, type ReactElement, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

/**
 * Internal Dependencies
 */
import type { Answers } from '@emforms/schema';
import { answerToText } from '@emforms/schema/client';
import { QueryView } from '@/admin/components';
import { type EntryAction, getEntry, getSourceEntry, isEntryId } from '@/admin/lib/api';
import { formatDateTime } from '@/admin/lib/format';
import { t } from '@/admin/lib/i18n';
import { answerFields } from '@/admin/lib/spine';
import type { EntryDetail, EntryListResponse } from '@/routes/admin/types';
import { isTextTarget } from '../../use-entry-keys';
import { EntryBody } from './entry-body';
import { SourceBody } from './source-body';

/**
 * Entry Drawer Props
 */
export interface EntryDrawerProps {
  /**
   * Entry id.
   */
  id: string;

  /**
   * Title of the form (for the subtitle).
   */
  formTitle: string;

  /**
   * Place in the loaded list ("2 of 6"), when known.
   */
  position: { at: number; total: number } | null;

  /**
   * Previous / next entry ids on the page.
   */
  siblings: { prev: string | null; next: string | null };

  /**
   * Opens another entry.
   */
  onNavigate: (id: string) => void;

  /**
   * Runs an action on this entry.
   */
  onAction: (action: EntryAction | 'not_spam_dialog') => void;

  /**
   * Closes the drawer.
   */
  onClose: () => void;
}

/** Focusable elements inside a node. */
function focusables(root: HTMLElement): HTMLElement[] {
  return [
    ...root.querySelectorAll<HTMLElement>(
      'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    ),
  ];
}

/** Questions that name a person: a "name" text question, then an email question. */
const NAME_LABEL = /\bname\b/i;

/**
 * The entry's name, as Typeform and Tally title a response: the person's name answer, else their email; null when
 * the form asks neither (an NPS score is not a name, V3-14).
 */
export function entryName(detail: Pick<EntryDetail, 'definition'> & { entry: { answers: Answers } }): string | null {
  const fields = answerFields(detail.definition.fields);
  const named = fields.find((x) => x.type === 'core/short_text' && NAME_LABEL.test(x.label));
  for (const f of [named, fields.find((x) => x.type === 'core/email')]) {
    const text = f ? answerToText(f, detail.entry.answers[f.id]) : '';
    if (text) return text;
  }
  return null;
}

/** Renders the drawer. */
export function EntryDrawer(props: EntryDrawerProps): ReactElement {
  const { id, siblings, onNavigate, onAction, onClose } = props;
  const qc = useQueryClient();
  const panel = useRef<HTMLElement>(null);
  const opener = useRef<Element | null>(null);
  const isEntry = isEntryId(id);
  const query = useQuery({ queryKey: ['emforms', 'entry', id], queryFn: () => getEntry(id, true), enabled: isEntry });
  const row = useQuery({
    queryKey: ['emforms', 'source-entry', id],
    queryFn: () => getSourceEntry(id),
    enabled: !isEntry,
  });
  // opening marks it read on the server: update the loaded list too, so the row is not bold until a refetch (m17)
  useEffect(() => {
    if (!query.data) return;
    qc.setQueriesData<EntryListResponse>({ queryKey: ['emforms', 'entries'] }, (old) =>
      old
        ? { ...old, items: old.items.map((r) => (r.id === id && r.status === 'new' ? { ...r, status: 'read' } : r)) }
        : old,
    );
  }, [query.data, id, qc]);
  useEffect(() => {
    opener.current = document.activeElement;
    panel.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => (opener.current as HTMLElement | null)?.focus?.();
  }, []);
  const entry = isEntry ? query.data?.entry : undefined;
  const keys = useRef({ siblings, entry, onNavigate, onAction, onClose });
  keys.current = { siblings, entry, onNavigate, onAction, onClose };
  // j/k/s/e/# work wherever focus is while the drawer is open (a button, the panel, the page), except while typing.
  useEffect(() => {
    /** Handles one shortcut. */
    const onShortcut = (e: globalThis.KeyboardEvent): void => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || isTextTarget(e.target)) return;
      // a confirm dialog on top of the drawer owns the keys (toasts are role="dialog" too, inside a live region)
      const dialogs = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')];
      if (dialogs.filter((d) => !d.closest('[aria-live]')).length > 1) return;
      const { siblings: sib, entry: en, onNavigate: go, onAction: act, onClose: close } = keys.current;
      const k = e.key;
      // Esc also closes when focus fell out of the panel (Safari does not focus a clicked button)
      if (k === 'Escape') {
        e.preventDefault();
        close();
        return;
      }
      const run =
        k === 'j' && sib.next
          ? () => go(sib.next as string)
          : k === 'k' && sib.prev
            ? () => go(sib.prev as string)
            : k === 's' && en
              ? () => act(en.starred ? 'unstar' : 'star')
              : (k === 'e' || k === '#') && en && en.status !== 'trash'
                ? () => act('trash')
                : null;
      if (!run) return;
      e.preventDefault();
      run();
    };
    document.addEventListener('keydown', onShortcut);
    return () => document.removeEventListener('keydown', onShortcut);
  }, []);
  /** Esc closes; Tab stays inside. */
  const onKey = (e: KeyboardEvent<HTMLElement>): void => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab' || !panel.current) return;
    const list = focusables(panel.current);
    const first = list[0];
    const last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last?.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first?.focus();
    }
  };
  const when = entry?.createdAt ?? row.data?.createdAt;
  // add-on rows (a partial entry) are named by the person's answer too; their source label leads the subtitle
  const name = query.data
    ? entryName(query.data)
    : row.data
      ? entryName({ definition: row.data.definition, entry: { answers: row.data.answers } })
      : null;
  const tag = isEntry ? '' : row.data ? `${row.data.source.label} · ` : '';
  const title = name ?? (when ? t('drawer.titleAt', { when: formatDateTime(when) }) : t('drawer.title'));
  const subtitle = when
    ? tag +
      (props.position
        ? t('drawer.position', {
            form: props.formTitle,
            when: formatDateTime(when),
            at: props.position.at,
            total: props.position.total,
          })
        : t('drawer.subtitle', { form: props.formTitle, when: formatDateTime(when) }))
    : null;
  return createPortal(
    <div className="emf-admin-drawer-layer">
      <div className="emf-admin-drawer-backdrop" aria-hidden="true" onClick={onClose} />
      <aside
        ref={panel}
        className="emf-admin-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby="emf-drawer-title"
        onKeyDown={onKey}
        data-testid="emforms-entry-drawer"
      >
        <header className="emf-admin-drawer__head">
          <div className="emf-admin-drawer__titles">
            <h2 id="emf-drawer-title" className="emf-admin-h2 emf-admin-drawer__title" title={title}>
              {title}
            </h2>
            {subtitle ? <p className="emf-admin-muted emf-admin-small">{subtitle}</p> : null}
          </div>
          <div className="emf-admin-drawer__nav">
            <Button
              variant="ghost"
              size="base"
              shape="square"
              aria-label={t('drawer.prev')}
              disabled={!siblings.prev}
              onClick={() => siblings.prev && onNavigate(siblings.prev)}
            >
              <CaretLeft size={16} aria-hidden="true" className="emf-admin-flip" />
            </Button>
            <Button
              variant="ghost"
              size="base"
              shape="square"
              aria-label={t('drawer.next')}
              disabled={!siblings.next}
              onClick={() => siblings.next && onNavigate(siblings.next)}
            >
              <CaretRight size={16} aria-hidden="true" className="emf-admin-flip" />
            </Button>
            <Button
              variant="ghost"
              size="base"
              shape="square"
              aria-label={t('drawer.close')}
              onClick={onClose}
              data-autofocus
            >
              <X size={18} aria-hidden="true" />
            </Button>
          </div>
        </header>
        {entry ? (
          <div className="emf-admin-drawer__actions">
            <Button
              variant="secondary"
              size="base"
              aria-pressed={entry.starred}
              icon={<Star size={14} weight={entry.starred ? 'fill' : 'regular'} aria-hidden="true" />}
              onClick={() => onAction(entry.starred ? 'unstar' : 'star')}
            >
              {entry.starred ? t('drawer.unstar') : t('drawer.star')}
            </Button>
            {entry.status === 'spam' ? (
              <Button
                variant="secondary"
                size="base"
                onClick={() => onAction('not_spam_dialog')}
                data-testid="emforms-drawer-not-spam"
              >
                {t('entries.bulk.notSpam')}
              </Button>
            ) : entry.status !== 'trash' ? (
              <Button
                variant="secondary"
                size="base"
                onClick={() => onAction('spam')}
                data-testid="emforms-drawer-spam"
              >
                {t('entries.bulk.spam')}
              </Button>
            ) : null}
            {entry.status === 'trash' ? (
              <Button variant="secondary" size="base" onClick={() => onAction('restore')}>
                {t('entries.bulk.restore')}
              </Button>
            ) : (
              <Button variant="secondary" size="base" onClick={() => onAction('trash')}>
                {t('entries.bulk.trash')}
              </Button>
            )}
            {entry.status === 'spam' && entry.spamReason ? (
              <span className="emf-admin-warn-text">
                {t('drawer.spamReason', { reason: t(`entries.reason.${entry.spamReason}`) })}
              </span>
            ) : null}
          </div>
        ) : null}
        <div className="emf-admin-drawer__body">
          {isEntry ? (
            <QueryView query={query}>{(detail) => <EntryBody detail={detail} />}</QueryView>
          ) : (
            <QueryView query={row}>{(detail) => <SourceBody detail={detail} />}</QueryView>
          )}
        </div>
      </aside>
    </div>,
    document.body,
  );
}

export default EntryDrawer;
