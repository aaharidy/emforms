/**
 * Published Toast
 *
 * After a publish: "Published version 3", where it lives, and a button that opens the live form.
 */

/**
 * External Dependencies
 */
import { useCallback } from 'react';

/**
 * Internal Dependencies
 */
import { t } from '@/admin/lib/i18n';
import { useBuilder } from '../../context';

/** Public link of a form. */
export function formUrl(slug: string): string {
  return `${window.location.origin}/f/${slug}`;
}

/** Returns a function that shows the published toast. */
export function usePublishedToast(): (rev: number, first: boolean) => void {
  const { state, toast } = useBuilder();
  const { slug } = state;
  return useCallback(
    (rev: number, first: boolean) => {
      toast?.({
        tone: 'success',
        title: t('publish.done', { rev }),
        description: first ? t('publish.live.first', { slug }) : t('publish.live', { slug }),
        action: { label: t('publish.viewLive'), onClick: () => window.open(formUrl(slug), '_blank', 'noopener') },
      });
    },
    [toast, slug],
  );
}
