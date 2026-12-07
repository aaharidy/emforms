/**
 * Inbox Keyboard Shortcuts
 *
 * Gmail-style triage on the entries list: j/k or ↓/↑ move, Enter or o opens, x selects, s stars, e or # moves to
 * trash, Esc clears the selection, ? lists the keys. Keys never fire while typing or while a dialog is open.
 */

/**
 * External Dependencies
 */
import { useEffect, useRef } from 'react';

/**
 * Internal Dependencies
 */
import { holdFocus } from '@/admin/lib/focus';

/** What the keys do. */
export interface EntryKeyHandlers {
  /** Row ids in order (entries and add-on rows). */
  ids: readonly string[];
  /** Opens a row. */
  onOpen: (id: string) => void;
  /** Toggles a row's selection. */
  onToggle: (id: string) => void;
  /** Stars or unstars a row. */
  onStar: (id: string) => void;
  /** Moves a row to the trash. */
  onTrash: (id: string) => void;
  /** Clears the selection. */
  onClear: () => void;
  /** Shows the shortcut list. */
  onHelp: () => void;
  /** Keys are on (off while the drawer or a dialog is open). */
  enabled: boolean;
}

/** True when the key press is typing: a text input, a text area, a select or editable text. */
export function isTextTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('[role="menu"], [role="listbox"], [role="combobox"]')) return true;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  return target instanceof HTMLInputElement && !['checkbox', 'radio', 'button'].includes(target.type);
}

/** True when the key press belongs to a text field, a menu or a dialog. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('[role="dialog"], [role="alertdialog"]')) return true;
  return isTextTarget(target);
}

/** True when focus is on a page control outside the rows (a switch, a tab, a button): list keys stay off. */
function onOtherControl(target: EventTarget | null): boolean {
  if (!(target instanceof Element) || target.closest('tr[data-entry-id]')) return false;
  return target.closest('button, a[href], input, [role="switch"], [role="tab"]') !== null;
}

/** Row element of an id. */
function rowEl(id: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`tr[data-entry-id="${CSS.escape(id)}"]`);
}

/** Wires the keys on the document. */
export function useEntryKeys(h: EntryKeyHandlers): void {
  const ref = useRef(h);
  ref.current = h;
  useEffect(() => {
    /** Handles one key. */
    const onKey = (e: KeyboardEvent): void => {
      const { ids, enabled } = ref.current;
      if (!enabled || e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      if (onOtherControl(e.target) && e.key !== '?' && e.key !== 'Escape') return;
      const row = (document.activeElement as Element | null)?.closest?.('tr[data-entry-id]');
      const current = row?.getAttribute('data-entry-id') ?? null;
      const at = current ? ids.indexOf(current) : -1;
      /** Focuses the row at an index. */
      const focusAt = (i: number): void => {
        const id = ids[Math.max(0, Math.min(ids.length - 1, i))];
        if (id) rowEl(id)?.focus();
      };
      const k = e.key;
      if (k === 'j' || k === 'ArrowDown') focusAt(at + 1);
      else if (k === 'k' || k === 'ArrowUp') focusAt(at < 0 ? 0 : at - 1);
      else if (k === '?') ref.current.onHelp();
      else if (k === 'Escape') ref.current.onClear();
      else if (current && (k === 'Enter' || k === 'o')) ref.current.onOpen(current);
      else if (current && k === 'x') ref.current.onToggle(current);
      else if (current && k === 's') ref.current.onStar(current);
      else if (current && (k === 'e' || k === '#')) {
        const next = ids[at + 1] ?? ids[at - 1];
        ref.current.onTrash(current);
        // the list re-renders when the move lands: keep focus on the next row, never the page top
        if (next) {
          rowEl(next)?.focus();
          holdFocus(() => rowEl(next));
        }
      } else return;
      e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}
