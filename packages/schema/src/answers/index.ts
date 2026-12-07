/**
 * Answers Barrel (pure, no Zod: safe for the browser)
 */

export { validateChoice } from './choice';
export { type DecodedAnswer, type DecodeOptions, decodeAnswer, decodeAnswers, SEALED_ANSWER_KEY } from './decode';
export { isFileAccepted, validateFile } from './file';
export {
  hasControlChars,
  isEmail,
  isHttpUrl,
  isIsoDate,
  isIsoLocalDateTime,
  isIsoTimestamp,
  isLanguageTag,
  isPhone,
  isRelativePath,
  isSafeLinkUrl,
  stripControlChars,
} from './formats';
export { validateConsent, validateDate, validateYesNo } from './misc';
export { validateNps, validateNumber, validateRating, validateScale } from './numeric';
export {
  ANSWER_ERROR_CODES,
  type AnswerErrorCode,
  type AnswerResult,
  type AnswerValidator,
  failAnswer,
  isBlank,
  okAnswer,
} from './result';
export { type FieldError, type SubmissionOptions, type SubmissionResult, validateSubmission } from './submission';
export {
  cleanText,
  normalizeEmail,
  validateEmail,
  validateHidden,
  validateLongText,
  validatePhone,
  validateShortText,
  validateUrl,
} from './text';
export { type AnswerTextOptions, answerToText, type TextLookup } from './to-text';
export { type AnswerValidators, CORE_ANSWER_VALIDATORS, validateAnswer } from './validate';
