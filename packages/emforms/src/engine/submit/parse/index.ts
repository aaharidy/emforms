/**
 * Submit Parse Step
 *
 * Raw bytes → answers, files and control fields. JSON = JS path; multipart / urlencoded = no-JS path (field names per
 * the render lane's wire protocol: `_token`, `_back`, `_draft`, `_hp`, `_lang`, `_kept.<id>`, `_other.<id>`).
 */

/**
 * Internal Dependencies
 */
import type { AnswerValue } from '@emforms/schema';
import { InvalidRequestError } from '@/engine/errors';
import { boundaryOf, MultipartError, type PartList, parseMultipart, parseUrlEncoded } from './multipart';

/** One uploaded file in a no-JS body. */
export interface FilePart {
  /** Original name (cleaned before storing). */
  filename: string;
  /** Bytes. */
  bytes: Uint8Array;
}

/** Parsed submit. */
export interface ParsedSubmit {
  /** True for the JSON (JS) path. */
  js: boolean;
  /** Signed form token. */
  token: string;
  /** Client idempotency key (JS only). */
  idemKey: string | null;
  /** Relative page path to return to. */
  back: string;
  /** Honeypot value. */
  hp: string;
  /** Language shown. */
  lang: string;
  /** Signed draft ref, when the page came from a reject. */
  draftRef: string | null;
  /** Turnstile response. */
  turnstile: string;
  /** Raw answers by field id. */
  answers: Record<string, AnswerValue>;
  /** "Other" texts by field id (no-JS). */
  others: Record<string, string>;
  /** Files in the body by field id (no-JS). */
  files: Record<string, FilePart[]>;
  /** Kept / uploaded upload ids by field id. */
  uploads: Record<string, string[]>;
  /** Answer parts past the parser's part cap (not read; the submit becomes a draft). */
  dropped: number;
  /** Field ids whose file was dropped for a bad file name. */
  badFiles: string[];
}

/** Same-origin relative path only; anything else becomes "/". */
export function safeBack(back: unknown): string {
  const s = typeof back === 'string' ? back : '';
  return /^\/(?![/\\])[^\s\\]{0,2047}$/.test(s) ? s : '/';
}

/** Appends a value to a multi-value map. */
function push(map: Record<string, AnswerValue>, key: string, value: string): void {
  const prev = map[key];
  if (prev === undefined) map[key] = value;
  else map[key] = [...(Array.isArray(prev) ? (prev as string[]) : [String(prev)]), value];
}

/** Appends to a list in a map. */
function addTo<T>(map: Record<string, T[]>, key: string, value: T): void {
  const list = map[key] ?? [];
  list.push(value);
  map[key] = list;
}

/** Builds the parsed submit from form parts. */
function fromParts({ parts, dropped, badFiles }: PartList): ParsedSubmit {
  const out: ParsedSubmit = {
    js: false,
    token: '',
    idemKey: null,
    back: '/',
    hp: '',
    lang: '',
    draftRef: null,
    turnstile: '',
    answers: {},
    others: {},
    files: {},
    uploads: {},
    dropped,
    badFiles,
  };
  for (const p of parts) {
    if (p.kind === 'file') {
      if (p.bytes.byteLength > 0 && !p.name.startsWith('_'))
        addTo(out.files, p.name, { filename: p.filename, bytes: p.bytes });
      continue;
    }
    const v = p.value;
    if (p.name === '_token') out.token = v;
    else if (p.name === '_back') out.back = safeBack(v);
    else if (p.name === '_hp') out.hp = v;
    else if (p.name === '_lang') out.lang = v.slice(0, 16);
    else if (p.name === '_draft') out.draftRef = v || null;
    else if (p.name === 'cf-turnstile-response') out.turnstile = v;
    else if (p.name.startsWith('_kept.')) {
      if (v) addTo(out.uploads, p.name.slice(6), v);
    } else if (p.name.startsWith('_other.')) out.others[p.name.slice(7)] = v;
    else if (!p.name.startsWith('_')) push(out.answers, p.name, v);
  }
  return out;
}

/** Builds the parsed submit from the JS JSON body. */
function fromJson(body: Uint8Array): ParsedSubmit {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(new TextDecoder().decode(body)) as Record<string, unknown>;
  } catch {
    throw new InvalidRequestError('Body is not valid JSON');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new InvalidRequestError('Body must be an object');
  const answers = (data.answers && typeof data.answers === 'object' ? data.answers : {}) as Record<string, AnswerValue>;
  return {
    js: true,
    token: typeof data.token === 'string' ? data.token : '',
    idemKey: typeof data.idemKey === 'string' ? data.idemKey : null,
    back: safeBack(data.back),
    hp: typeof data.hp === 'string' ? data.hp : '',
    lang: typeof data.lang === 'string' ? data.lang.slice(0, 16) : '',
    draftRef: typeof data.draft === 'string' ? data.draft : null,
    turnstile: typeof data.turnstile === 'string' ? data.turnstile : '',
    answers,
    others: {},
    files: {},
    uploads: {},
    dropped: 0,
    badFiles: [],
  };
}

/** Parses the raw submit body by content type. Throws `InvalidRequestError` on anything malformed. */
export function parseSubmit(body: Uint8Array, contentType: string): ParsedSubmit {
  const type = contentType.toLowerCase();
  try {
    if (type.startsWith('application/json')) return fromJson(body);
    if (type.startsWith('multipart/form-data')) {
      const boundary = boundaryOf(contentType);
      if (!boundary) throw new InvalidRequestError('Missing multipart boundary');
      return fromParts(parseMultipart(body, boundary));
    }
    if (type.startsWith('application/x-www-form-urlencoded')) return fromParts(parseUrlEncoded(body));
  } catch (error) {
    if (error instanceof MultipartError) throw new InvalidRequestError('Malformed form body');
    throw error;
  }
  throw new InvalidRequestError('Unsupported content type');
}
