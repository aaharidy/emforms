/**
 * Import API Client
 *
 * Reads the official forms plugin's own private routes (same admin session) and posts what it got to our import
 * routes. `apiFetch` adds `X-EmDash-Request: 1`. Failures keep the server's stable `code`.
 */

/**
 * EmDash / Astro Dependencies
 */
import { apiFetch } from 'emdash/plugin-utils';

/**
 * Internal Dependencies
 */
import type { EntriesResult, FormReport } from '@/import';

/** Our plugin routes. */
const OURS = '/_emdash/api/plugins/emforms';

/** The official forms plugin's routes (plugin id `emdash-forms`). */
const OFFICIAL = '/_emdash/api/plugins/emdash-forms';

/** Submissions read from the official plugin per call. */
export const SOURCE_PAGE = 50;

/** A failed call with a stable code. */
export class ImportApiError extends Error {
  /** Stable code. */
  readonly code: string;
  /** HTTP status. */
  readonly status: number;

  /** Builds the error. */
  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'ImportApiError';
    this.code = code;
    this.status = status;
  }
}

/** POSTs JSON and unwraps `{ data }`, or throws with the server's `{ error: { code, message } }`. */
async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await apiFetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as { data?: T; error?: { code?: string; message?: string } };
  if (!res.ok) {
    const fallback = res.status === 404 ? 'NOT_FOUND' : res.status === 403 ? 'FORBIDDEN' : 'REQUEST_FAILED';
    throw new ImportApiError(json.error?.code ?? fallback, json.error?.message ?? '', res.status);
  }
  return json.data as T;
}

/** One page of a list. */
export interface SourcePage {
  /** Raw items. */
  items: Array<Record<string, unknown>>;
  /** Next cursor. */
  cursor?: string | null;
  /** More pages. */
  hasMore?: boolean;
}

/** Result of importing one form. */
export interface FormImportResult {
  /** emforms form id. */
  formId: string;
  /** False when an earlier import was found. */
  created: boolean;
  /** Slug of the draft. */
  slug: string;
}

/** Everything the import page and its runner call. */
export interface ImportApi {
  /** Official forms (up to 100). */
  officialForms(): Promise<SourcePage>;
  /** One page of an official form's submissions, newest first. */
  officialSubmissions(formId: string, cursor: string | null): Promise<SourcePage>;
  /** Dry run. */
  dryRun(forms: unknown[]): Promise<{ forms: FormReport[]; unreadable: number }>;
  /** Imports one form as a draft. */
  importForm(form: unknown, withEntries: boolean): Promise<FormImportResult>;
  /** Imports up to 10 submissions. */
  importEntries(sourceFormId: string, submissions: unknown[]): Promise<EntriesResult>;
}

/** The real client. */
export const importApi: ImportApi = {
  officialForms: () => post<SourcePage>(`${OFFICIAL}/forms/list`, {}),
  officialSubmissions: (formId, cursor) =>
    post<SourcePage>(`${OFFICIAL}/submissions/list`, { formId, limit: SOURCE_PAGE, ...(cursor ? { cursor } : {}) }),
  dryRun: (forms) => post(`${OURS}/import/official/dry-run`, { forms }),
  importForm: (form, withEntries) => post(`${OURS}/import/official/form`, { form, withEntries }),
  importEntries: (sourceFormId, submissions) => post(`${OURS}/import/official/entries`, { sourceFormId, submissions }),
};

/** Code of any thrown value. */
export function codeOf(error: unknown): string {
  return error instanceof ImportApiError ? error.code : 'REQUEST_FAILED';
}
