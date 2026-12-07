/**
 * Mapping Suggestion Types (SDK 1.1)
 *
 * Inputs of `suggestMapping()`: form fields, provider rules and the concepts both sides can name.
 */

/** Common contact concepts the mapping suggester knows (SDK 1.1). */
export type MappingConcept =
  | 'email'
  | 'first_name'
  | 'last_name'
  | 'name'
  | 'phone'
  | 'company'
  | 'job_title'
  | 'website'
  | 'city'
  | 'country'
  | 'zip'
  | 'message'
  | 'consent';

/** A form field as the mapping UI knows it (input of `suggestMapping`). */
export interface SuggestField {
  /** Field id. */
  id: string;
  /** Question label (plain text). */
  label: string;
  /** Field type id, e.g. `core/email`. */
  type?: string;
  /** A sample answer (used when the type says nothing). */
  sample?: unknown;
}

/** A provider rule for `suggestMapping`: this target key takes the question that holds this concept. */
export interface SuggestRule {
  /** Provider target key, e.g. `email_address`, `firstName`. */
  key: string;
  /** Concept the question must hold. */
  concept: MappingConcept;
}
