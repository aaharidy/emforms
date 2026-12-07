/**
 * Visitor Message Table
 *
 * The only place for visitor-facing text that does not come from the form definition.
 */

/** Default visitor messages (English); `display.labels`, the i18n overlay (`msg.<key>`) and render options override them. */
export const MESSAGES = {
  placeholder: 'This form is coming soon.',
  unavailable: 'This form is not available right now.',
  optional: '(optional)',
  ifApplies: '(if it applies to you)',
  newTab: '(opens in a new tab)',
  select: 'Select an option',
  other: 'Other',
  otherLabel: 'Your answer for Other',
  yes: 'Yes',
  no: 'No',
  pressEnter: 'press Enter ↵',
  questionOf: 'Question {n} of {total}',
  pageOf: 'Page {n} of {total}',
  progress: 'Progress',
  chars: '{count} / {max}',
  maxChars: 'Up to {max} characters.',
  fileDrop: 'Choose a file or drag it here',
  filesDrop: 'Choose files or drag them here',
  fileHint: '{types} · up to {size}',
  fileHintAny: 'Any file up to {size}',
  fileImages: 'images',
  fileVideos: 'videos',
  fileAudio: 'audio',
  fileKept: 'File kept: {name}',
  uploading: '{name}: {pct}% uploaded',
  uploaded: '{name}: uploaded',
  removeFile: 'Remove {name}',
  fileRemoved: '{name} removed.',
  ratingValue: '{n} of {max}',
  sending: 'Sending your answers…',
  previewSent: 'Preview only: nothing was sent.',
  back: 'Back to the page you came from',
  errorSummary: 'There is a problem',
  errorCount: '{count} answers need a fix.',
  continue: 'Continue',
  unknownField: 'This question cannot be shown.',
  honeypot: 'Leave this field empty',
} as const;

/** One message key. */
export type MessageKey = keyof typeof MESSAGES;

/**
 * Error text per stable code. Field codes match `ANSWER_ERROR_CODES` of `@emforms/schema`; then client-only codes
 * and form-level codes from the engine. Unknown codes fall back to `INVALID`.
 */
export const ERROR_MESSAGES = {
  REQUIRED: 'Answer this question.',
  REQUIRED_TEXT: 'Enter your answer.',
  REQUIRED_EMAIL: 'Enter your email address.',
  REQUIRED_PHONE: 'Enter your phone number.',
  REQUIRED_URL: 'Enter a web address.',
  REQUIRED_NUMBER: 'Enter a number.',
  REQUIRED_DATE: 'Enter a date.',
  REQUIRED_CHOICE: 'Choose an answer.',
  REQUIRED_MULTI: 'Choose at least one answer.',
  REQUIRED_SCORE: 'Choose a score.',
  REQUIRED_FILE: 'Add a file.',
  INVALID: 'Check this answer.',
  INVALID_TYPE: 'Check this answer.',
  TOO_SHORT: 'Use at least {min} characters.',
  TOO_LONG: 'Use {max} characters or fewer.',
  INVALID_EMAIL: 'Enter an email address like name@example.com.',
  INVALID_PHONE: 'Enter a phone number with 6 to 20 digits (spaces, +, - and brackets are fine).',
  INVALID_URL: 'Enter a web address like https://example.com.',
  NOT_A_NUMBER: 'Enter a number.',
  NOT_AN_INTEGER: 'Enter a whole number.',
  TOO_SMALL: 'Enter {min} or more.',
  TOO_LARGE: 'Enter {max} or less.',
  STEP_MISMATCH: 'Enter a number in steps of {step}.',
  OUT_OF_RANGE: 'Pick one of the values shown.',
  INVALID_DATE: 'Enter a real date.',
  DATE_TOO_EARLY: 'Pick {min} or later.',
  DATE_TOO_LATE: 'Pick {max} or earlier.',
  INVALID_OPTION: 'Pick one of the options.',
  OTHER_NOT_ALLOWED: 'Pick one of the options.',
  TOO_FEW_SELECTED: 'Pick at least {min}.',
  TOO_MANY_SELECTED: 'Pick no more than {max}.',
  FILE_TOO_LARGE: 'Pick a file of {size} or less.',
  TOO_MANY_FILES: 'Pick no more than {max} files.',
  FILE_TYPE_NOT_ALLOWED: 'Pick a file of an allowed type.',
  UNSUPPORTED_FIELD_TYPE: 'This question cannot be answered here.',
  OTHER_REQUIRED: 'Type your answer for Other.',
  CONSENT_REQUIRED: 'Tick the box to continue.',
  UPLOAD_FAILED: 'The file did not upload. Pick it again.',
  UPLOAD_PENDING: 'Wait until the file has uploaded.',
  TOKEN_EXPIRED: 'This page was open too long. Send it again.',
  RATE_LIMITED: 'Too many tries. Wait a minute and send it again.',
  TURNSTILE_FAILED: 'The spam check did not pass. Try again.',
  FORM_CLOSED: 'This form is closed.',
  FORM_FULL: 'This form is full. It isn’t taking more answers.',
  FORM_NOT_OPEN: 'This form isn’t open yet. Come back later.',
  FORM_CHANGED: 'This form was updated. Check your answers and send it again.',
  UPLOAD_QUOTA_EXCEEDED: 'This form cannot take more files today.',
  TOO_MANY_ANSWERS: 'Some answers could not be read. Check the answers below and send them again.',
  FILE_NAME_INVALID: 'Rename the file (a shorter name, no slashes) and pick it again.',
  ENTRY_TOO_LARGE: 'Your answers are too long to send. Shorten the longest ones and send them again.',
  INVALID_REQUEST: 'Something was wrong with that request. Reload the page and try again.',
  NETWORK: 'Your answers were not sent. Check your connection and send them again.',
  SERVER: 'Something went wrong on our side. Send your answers again.',
} as const;

/** One error code with a default text. */
export type ErrorCode = keyof typeof ERROR_MESSAGES;

/** Messages the client runtime needs (put in the config JSON, so the client ships no text). */
export const CLIENT_MESSAGE_KEYS = [
  'questionOf',
  'pageOf',
  'chars',
  'uploading',
  'uploaded',
  'removeFile',
  'fileRemoved',
  'sending',
  'previewSent',
  'errorSummary',
  'errorCount',
  'pressEnter',
] as const satisfies readonly MessageKey[];

/** Visitor message overrides (keys of `MESSAGES` and `ERROR_MESSAGES`). */
export type MessageOverrides = Partial<Record<MessageKey | ErrorCode, string>>;
