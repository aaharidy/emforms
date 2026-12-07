/**
 * Toaster
 *
 * Shows emforms toasts (Kumo `Toasty` on our own manager). The `Page` primitive renders it once per page; a page
 * that does not use `Page` (the builder) renders `<Toaster placement="center" />` itself, so toasts sit bottom-centre
 * over the preview instead of over the field settings pane.
 */

/**
 * External Dependencies
 */
import { Toasty } from '@cloudflare/kumo';
import { type ReactElement, useEffect, useState } from 'react';

/**
 * Internal Dependencies
 */
import { emformsToasts } from './toasts';

/**
 * Toaster Props
 */
export interface ToasterProps {
  /**
   * Where toasts show: the bottom end (Kumo default) or the bottom centre.
   * @default 'end'
   */
  placement?: 'end' | 'center';
}

/** Renders the toast viewport. */
export function Toaster({ placement = 'end' }: ToasterProps): ReactElement {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (placement !== 'center') return;
    const el = document.createElement('div');
    el.className = 'emf-admin-toasts emf-admin-toasts--center';
    document.body.append(el);
    setHost(el);
    return () => el.remove();
  }, [placement]);
  return (
    <Toasty toastManager={emformsToasts} {...(host ? { container: host } : {})}>
      {null}
    </Toasty>
  );
}

export default Toaster;
