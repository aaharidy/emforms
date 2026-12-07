/**
 * Form Page Check
 *
 * Says whether the site has the `/f/[slug]` page (it answers `/f/__emforms_check` with a marker), or shows the file to add.
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { ArrowClockwise, CheckCircle, WarningCircle } from '@phosphor-icons/react';
import { type UseQueryResult, useQuery } from '@tanstack/react-query';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { t } from '@/admin/lib/i18n';

/** The page file to copy into the site. */
export const PAGE_SNIPPET = `---
import FormPage from 'emforms/astro/FormPage.astro';
import Layout from '../../layouts/Layout.astro';
const { slug } = Astro.params;
---
<Layout><FormPage slug={slug} /></Layout>`;

/** Checks `/f/__emforms_check` (the page answers with a `data-emforms-check` marker). */
export function useFormPageCheck(): UseQueryResult<boolean> {
  return useQuery({
    queryKey: ['emforms', 'form-page-check'],
    queryFn: async () => {
      const r = await fetch('/f/__emforms_check');
      return r.ok && (await r.text()).includes('data-emforms-check');
    },
    staleTime: 60_000,
    retry: false,
  });
}

/**
 * Form Page Check Props
 */
export interface FormPageCheckProps {
  /**
   * The check query (true = installed).
   */
  query: UseQueryResult<boolean>;
}

/** Renders the check result. */
export function FormPageCheck({ query }: FormPageCheckProps): ReactElement {
  if (query.isPending) {
    return (
      <p className="emf-admin-muted" role="status">
        {t('share.page.checking')}
      </p>
    );
  }
  if (query.data) {
    return (
      <p className="emf-admin-ok-text" role="status">
        <CheckCircle size={16} aria-hidden="true" /> {t('share.page.ok')}
      </p>
    );
  }
  return (
    <div className="emf-admin-stack-sm" role="status">
      <p className="emf-admin-warn-text">
        <WarningCircle size={16} aria-hidden="true" /> {t('share.page.missing')}
      </p>
      <p className="emf-admin-help">
        <code>src/pages/f/[slug].astro</code>
      </p>
      <pre className="emf-admin-code">
        <code>{PAGE_SNIPPET}</code>
      </pre>
      <Button
        variant="secondary"
        size="base"
        icon={<ArrowClockwise size={14} aria-hidden="true" />}
        onClick={() => void query.refetch()}
      >
        {t('settings.fPage.again')}
      </Button>
    </div>
  );
}

export default FormPageCheck;
