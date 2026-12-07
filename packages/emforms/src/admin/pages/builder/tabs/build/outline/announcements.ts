/**
 * Drag Announcements
 *
 * Screen reader text for dnd-kit; skips the first self-`onDragOver` so "Picked up" is not lost.
 */

/**
 * External Dependencies
 */
import type { Announcements, ScreenReaderInstructions } from '@dnd-kit/core';

/**
 * Internal Dependencies
 */
import type { Field } from '@emforms/schema';
import { t } from '@/admin/lib/i18n';

/** Instructions read when a grip gets focus. */
export const screenReaderInstructions: ScreenReaderInstructions = { draggable: t('announce.instructions') };

/** Label of a field for announcements. */
function labelOf(id: string, fields: readonly Field[]): string {
  return fields.find((f) => f.id === id)?.label || t('outline.untitled');
}

/** Fields a person counts as questions (page breaks and hidden fields are not, like the outline count). */
function questionsOf(fields: readonly Field[]): readonly Field[] {
  return fields.filter((f) => f.type !== 'core/page_break' && f.type !== 'core/hidden');
}

/** 1-based position among the questions (a page break reads as the question after it). */
export function posOf(id: string, fields: readonly Field[]): number {
  const at = fields.findIndex((f) => f.id === id);
  if (at < 0) return 0;
  const before = questionsOf(fields.slice(0, at)).length;
  return Math.min(before + 1, Math.max(questionsOf(fields).length, 1));
}

/** Number of questions (page breaks are not counted). */
export function questionTotal(fields: readonly Field[]): number {
  return questionsOf(fields).length;
}

/** Builds announcements that read the current list. */
export function buildAnnouncements(getFields: () => readonly Field[]): Announcements {
  let skipSelfOver = false;
  return {
    /** Read on pick-up. */
    onDragStart({ active }) {
      const fields = getFields();
      skipSelfOver = true;
      return t('announce.pickUp', {
        label: labelOf(String(active.id), fields),
        pos: posOf(String(active.id), fields),
        total: questionTotal(fields),
      });
    },
    /** Read when the target changes. */
    onDragOver({ active, over }) {
      const first = skipSelfOver;
      skipSelfOver = false;
      if (first && over?.id === active.id) return undefined;
      const fields = getFields();
      if (!over) return undefined;
      return t('announce.over', {
        label: labelOf(String(active.id), fields),
        pos: posOf(String(over.id), fields),
        total: questionTotal(fields),
      });
    },
    /** Read on drop. */
    onDragEnd({ active, over }) {
      const fields = getFields();
      const target = over ? String(over.id) : String(active.id);
      return t('announce.drop', {
        label: labelOf(String(active.id), fields),
        pos: posOf(target, fields),
        total: questionTotal(fields),
      });
    },
    /** Read on cancel. */
    onDragCancel({ active }) {
      const fields = getFields();
      return t('announce.cancel', { label: labelOf(String(active.id), fields), pos: posOf(String(active.id), fields) });
    },
  };
}
