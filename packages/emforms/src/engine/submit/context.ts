/**
 * Submit Context
 *
 * State shared by the submit steps of one request.
 */

/**
 * Internal Dependencies
 */
import type { FormDoc, FormRevision, Id } from '@emforms/schema';
import type { SubmitState } from '@emforms/sdk';
import type { EngineDeps, RequestInfo } from '@/engine/deps';
import type { TokenData } from '@/security';
import type { ParsedSubmit } from './parse';
import type { Validated } from './validate';

/** One submit in flight. */
export interface SubmitContext {
  /** Ports. */
  deps: EngineDeps;
  /** Parsed body. */
  parsed: ParsedSubmit;
  /** Verified token. */
  token: TokenData;
  /** Form doc. */
  form: FormDoc;
  /** Form id. */
  formId: string;
  /** Live published revision (answers and spam checks; never the one the token names). */
  revision: FormRevision;
  /** Validation result. */
  validated: Validated;
  /** Hook state. */
  state: SubmitState;
  /** Request facts. */
  request: RequestInfo;
  /** Salted IP hash, or null when the IP is unknown. */
  ipHash: string | null;
  /** Queries spent so far (for the subrequest budget of `after()`). */
  spent(): number;
}

/** Ending id, relative redirect, and whether logic picked a non-default ending, for an accepted submit. */
export function endingOf(
  revision: FormRevision,
  picked: Id | null,
): { ending: Id | null; redirect: string | null; picked: boolean } {
  const endings = revision.definition.endings;
  const ending = endings.find((e) => e.id === picked) ?? endings[0];
  const url = ending?.redirectUrl ?? '';
  const redirect = /^\/(?![/\\])/.test(url) ? url : null;
  return { ending: ending?.id ?? null, redirect, picked: ending !== undefined && ending !== endings[0] };
}
