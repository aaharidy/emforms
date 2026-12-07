/**
 * Submit Responses
 *
 * No JS: 303 with a relative `Location` (EmDash checks absolute ones against the internal URL). JS: JSON.
 */

/**
 * EmDash / Astro Dependencies
 */
import { pluginResponse } from 'emdash';

/**
 * Internal Dependencies
 */
import type { SubmitOutcome } from '@/engine/submit';

/** JSON body as a raw response. */
export function jsonResponse(status: number, body: unknown): unknown {
  return pluginResponse({
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: { kind: 'text', value: JSON.stringify(body) },
  });
}

/** 303 to a relative path. */
export function seeOther(location: string): unknown {
  return pluginResponse({ status: 303, headers: { location } });
}

/** Adds `key=value` (plus `more` pairs) and the form anchor to a relative path. */
export function withParam(
  back: string,
  key: string,
  value: string,
  formId: string | null,
  more: Record<string, string> = {},
): string {
  const [path = '/'] = back.split('#');
  const sep = path.includes('?') ? '&' : '?';
  const pairs = Object.entries({ [key]: value, ...more }).map(([k, v]) => `${k}=${encodeURIComponent(v)}`);
  return `${path}${sep}${pairs.join('&')}${formId ? `#emf-${formId}` : ''}`;
}

/** Turns an outcome into the raw response. */
export function respondSubmit(outcome: SubmitOutcome): unknown {
  if (outcome.kind === 'accepted') {
    if (outcome.js) return jsonResponse(200, { ok: true, ending: outcome.ending, redirect: outcome.redirect });
    const more: Record<string, string> = {
      ...(outcome.picked && outcome.ending ? { emf_e: outcome.ending } : {}),
      ...(outcome.recall ? { emf_r: outcome.recall } : {}),
    };
    return seeOther(outcome.redirect ?? withParam(outcome.back, 'emf', 'ok', outcome.formId, more));
  }
  const ending = outcome.ending ? { ending: outcome.ending } : {};
  if (outcome.js) {
    return jsonResponse(outcome.status, { ok: false, code: outcome.code, errors: outcome.errors, ...ending });
  }
  // no JS: the page shows that ending (render `status=ok` + `emf_e`)
  if (outcome.ending) return seeOther(withParam(outcome.back, 'emf', 'ok', outcome.formId, { emf_e: outcome.ending }));
  return seeOther(outcome.draftUrl ?? withParam(outcome.back, 'emf', 'err', outcome.formId));
}
