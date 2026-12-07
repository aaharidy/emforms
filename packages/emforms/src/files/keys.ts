/**
 * Private Store Keys
 */

/** Private store key of an upload: `emforms/<formId>/<day>/<uploadId>`. */
export function fileKey(formId: string, day: string, uploadId: string): string {
  return `emforms/${formId}/${day}/${uploadId}`;
}
