/**
 * Engine Barrel
 *
 * Use cases, one folder each. The engine never imports EmDash; it gets ports (`deps.ts`, `ports.ts`).
 */

export { type CounterTotals, countersFor, statusKey, sumCounters } from './counters';
export type * from './deps';
export { changeStatus, deleteEntries, type StatusChange, sendNotificationsFor } from './entries';
export * from './errors';
export { acceptEvents, flushDeltas, type EventsResult } from './events';
export { claimUploads, deleteEntryFiles, resolveUploads, type StoredUpload, storeInlineFiles } from './files';
export {
  createForm,
  defaultSettings,
  emptyDefinition,
  type FormWrite,
  publishForm,
  SLUG_PATTERN,
  saveFormDraft,
  setFormStatus,
} from './forms';
export { createBudget, deliverJob, retryDueJobs } from './outbox';
export type * from './ports';
export { eraseSubject, exportSubject, findSubjectEntries, type SubjectMatches } from './privacy';
export { API_BASE, issueFreshToken, type RenderOutput, type RenderRequest, renderForRequest } from './render';
export { runRetention } from './retention';
export { type SubmitOutcome, submitEntry } from './submit';
export { sweepShortLived } from './sweep';
export { acceptUpload, type UploadInput } from './upload';
