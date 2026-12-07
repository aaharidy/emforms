/**
 * Catalog Helpers
 *
 * Why a template or theme from the `forms/catalog` route cannot be used now (generic over add-ons).
 */

/**
 * Internal Dependencies
 */
import { t } from '@/admin/lib/i18n';
import type { CatalogFlags } from '@/routes/admin/types';

/** Reason text for an item that cannot be applied, or null when it can. */
export function unavailableReason(item: CatalogFlags): string | null {
  if (item.canApply !== false) return null;
  return item.available ? t('catalog.reason.readOnly') : t('catalog.reason.off');
}
