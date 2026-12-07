/**
 * `@emdash-cms/admin` Test Stub
 *
 * Router and plugin hooks backed by `window.location` and a settable admin-modules map.
 */

/**
 * External Dependencies
 */
import { useEffect, useState } from 'react';

/** Admin modules returned by `usePluginAdmins()` (tests set it). */
export const pluginAdmins: { current: Record<string, unknown> } = { current: {} };

/** Plugin admin modules. */
export function usePluginAdmins(): Record<string, unknown> {
  return pluginAdmins.current;
}

/** Navigate: pushes the URL and tells subscribers. */
export function useNavigate(): (opts: {
  to: string;
  search?: Record<string, string>;
  replace?: boolean;
}) => Promise<void> {
  return async ({ to, search = {}, replace }) => {
    const qs = new URLSearchParams(search).toString();
    const url = `/_emdash/admin${to}${qs ? `?${qs}` : ''}`;
    if (replace) window.history.replaceState(null, '', url);
    else window.history.pushState(null, '', url);
    window.dispatchEvent(new Event('emf-test-nav'));
  };
}

/** Runs the selector and re-renders on test navigation. */
export function useParams(opts: { select?: () => unknown }): unknown {
  const [, bump] = useState(0);
  useEffect(() => {
    /** Re-renders. */
    const on = (): void => bump((n) => n + 1);
    window.addEventListener('emf-test-nav', on);
    return () => window.removeEventListener('emf-test-nav', on);
  }, []);
  return opts.select ? opts.select() : {};
}

/** Manifest with no add-on plugins. */
export async function fetchManifest(): Promise<{ plugins: Record<string, { enabled: boolean }> }> {
  return { plugins: {} };
}

/** Signed-in user returned by `useCurrentUser()` (tests may change it). */
export const currentUser: { current: { id: string; email: string; role: number } | undefined } = {
  current: { id: 'u_admin', email: 'admin@example.test', role: 50 },
};

/** The signed-in user (query-shaped, like EmDash's hook). */
export function useCurrentUser(): { data: { id: string; email: string; role: number } | undefined } {
  return { data: currentUser.current };
}
