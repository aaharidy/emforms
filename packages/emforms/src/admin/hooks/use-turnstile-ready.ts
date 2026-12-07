/**
 * Turnstile Ready
 *
 * Whether the site-wide Turnstile keys are saved in Forms settings, so a form's spam panel can say "Keys are set"
 * instead of asking for keys that exist (V3-38). Admins only (settings are theirs); null when unknown.
 */

/**
 * External Dependencies
 */
import { useQuery } from '@tanstack/react-query';

/**
 * Internal Dependencies
 */
import { getSettings } from '@/admin/lib/api';
import { useCaps } from './use-me';

/** True when both Turnstile keys are saved, false when not, null when this user cannot read settings. */
export function useTurnstileReady(): boolean | null {
  const caps = useCaps();
  const query = useQuery({
    queryKey: ['emforms', 'settings'],
    queryFn: getSettings,
    enabled: caps.manageSettings,
    staleTime: 60_000,
  });
  if (!caps.manageSettings || !query.data) return null;
  return Boolean(query.data.settings.spam.turnstileSiteKey && query.data.turnstileSecretHint);
}
