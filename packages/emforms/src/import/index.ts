/**
 * Import Barrel (official forms plugin → emforms)
 */

export { ImportError, type ImportErrorCode } from './errors';
export { type MappedField, mapField } from './official/map-fields';
export { type FieldMap, type MappedForm, mapForm } from './official/map-form';
export { mapEntry, statusFor } from './official/map-entry';
export {
  OFFICIAL_PLUGIN_ID,
  type OfficialField,
  type OfficialForm,
  type OfficialSubmission,
  officialFormSchema,
  officialSubmissionSchema,
} from './official/source';
export type { FieldReport, FormReport, ImportNote } from './report';
export { importRoutes } from './routes';
export {
  dryRun,
  ENTRY_BATCH,
  type EntriesResult,
  type ImportRecord,
  importEntries,
  importForm,
  recordName,
} from './service';
