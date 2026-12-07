/**
 * Forms API
 */

/**
 * Internal Dependencies
 */
import type { FormDefinition, FormSettings } from '@emforms/schema';
import type {
  BatchResult,
  CatalogResponse,
  FormDetail,
  FormRow,
  FormStats,
  RecentDeliveries,
  SaveResult,
  VersionRow,
} from '@/routes/admin/types';
import { get, post } from './client';

/** Lists every form. */
export function listForms(): Promise<FormRow[]> {
  return get<FormRow[]>('forms/list');
}

/** Counts for up to 10 forms. */
export function formStats(ids: string[]): Promise<FormStats[]> {
  return post<FormStats[]>('forms/stats', { ids });
}

/** Templates and themes. */
export function catalog(): Promise<CatalogResponse> {
  return get<CatalogResponse>('forms/catalog');
}

/** Creates a form. */
export function createForm(input: {
  title: string;
  template: string | null;
  mode?: 'classic' | 'conversational';
}): Promise<{ id: string; revision: string }> {
  return post('forms/create', input);
}

/** Reads one form. */
export function getForm(id: string): Promise<FormDetail> {
  return post<FormDetail>('forms/get', { id });
}

/** What an autosave sends. */
export interface SaveDraftInput {
  /** Form id. */
  id: string;
  /** Revision the client edited. */
  revision: string;
  /** New title. */
  title?: string;
  /** New slug. */
  slug?: string;
  /** Draft definition. */
  draft?: FormDefinition;
  /** Private settings. */
  settings?: FormSettings;
}

/** Saves the draft. */
export function saveDraft(input: SaveDraftInput, init: RequestInit = {}): Promise<SaveResult> {
  return post<SaveResult>('forms/save-draft', input, init);
}

/** Publishes the draft. */
export function publishForm(id: string, revision: string): Promise<SaveResult> {
  return post<SaveResult>('forms/publish', { id, revision });
}

/** Lists published versions. */
export function listVersions(id: string): Promise<VersionRow[]> {
  return post<VersionRow[]>('forms/versions', { id });
}

/** Copies a version into the draft. */
export function restoreVersion(id: string, revision: string, rev: number): Promise<SaveResult> {
  return post<SaveResult>('forms/restore-version', { id, revision, rev });
}

/** Copies a form. */
export function duplicateForm(id: string): Promise<{ id: string }> {
  return post('forms/duplicate', { id });
}

/** Closes or reopens a form. */
export function setFormStatus(id: string, status: 'published' | 'closed'): Promise<SaveResult> {
  return post<SaveResult>('forms/set-status', { id, status });
}

/** Deletes one batch (call until `done`). */
export function deleteFormBatch(id: string): Promise<BatchResult> {
  return post<BatchResult>('forms/delete', { id });
}

/** Last 5 deliveries. */
export function recentDeliveries(id: string): Promise<RecentDeliveries> {
  return post<RecentDeliveries>('forms/deliveries', { id });
}
