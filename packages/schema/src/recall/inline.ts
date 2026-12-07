/**
 * Inline Markup Parser
 *
 * `**bold**`, `_italic_`, `[text](url)` and recall tokens to an `InlineNode` tree. Never HTML;
 * unmatched markers stay literal text; `\` escapes a marker. Links allow only http(s), mailto and paths.
 */

/**
 * Internal Dependencies
 */
import type { Id } from '../ids';
import { isSafeLinkUrl } from '../answers/formats';
import { RECALL_TOKEN_PATTERN, type InlineNode } from '../types/recall';
import { collapseEmpty, EMPTY_RECALL } from './tokens';

/** Max nesting of bold / italic / link. */
const MAX_INLINE_DEPTH = 4;

/** Characters a backslash can escape. */
const ESCAPABLE = '*_[](){}\\';

/** Recall token anchored at a position. */
const RECALL_AT = new RegExp(RECALL_TOKEN_PATTERN.source, 'y');

/** True for a letter or digit (any script). */
function isWordChar(ch: string | undefined): boolean {
  return ch !== undefined && /[\p{L}\p{N}]/u.test(ch);
}

/** First index `>= from` of a `_` that can close an italic, or -1. */
function italicCloseFrom(text: string, from: number): number {
  for (let j = Math.max(from, 1); j < text.length; j++) {
    if (text[j] === '_' && text[j - 1] !== ' ' && text[j - 1] !== '\\' && !isWordChar(text[j + 1])) return j;
  }
  return -1;
}

/**
 * Memoises a forward search for calls with growing `from` (one parse pass), so a run of openers with no
 * closer costs one scan instead of one scan each.
 */
function forwardSearch(find: (from: number) => number): (from: number) => number {
  let lastFrom = -1;
  let lastHit = -1;
  return (from) => {
    if (lastFrom >= 0 && from >= lastFrom && (lastHit < 0 || lastHit >= from)) return lastHit;
    lastFrom = from;
    lastHit = find(from);
    return lastHit;
  };
}

/** Index of the last `[` at or before each position, built on first use. */
function lastBracketTable(text: string): Int32Array {
  const table = new Int32Array(text.length);
  let last = -1;
  for (let k = 0; k < text.length; k++) {
    if (text[k] === '[') last = k;
    table[k] = last;
  }
  return table;
}

/** Appends text, merging with a previous text node. */
function pushText(out: InlineNode[], text: string): void {
  if (text === '') return;
  const last = out[out.length - 1];
  if (last && last.type === 'text') last.text += text;
  else out.push({ type: 'text', text });
}

/** Parses one range of text. */
function parse(text: string, depth: number, allowLink: boolean): InlineNode[] {
  const out: InlineNode[] = [];
  const nextBold = forwardSearch((from) => text.indexOf('**', from));
  const nextItalic = forwardSearch((from) => italicCloseFrom(text, from));
  const nextLinkMid = forwardSearch((from) => text.indexOf('](', from));
  const nextParen = forwardSearch((from) => text.indexOf(')', from));
  let brackets: Int32Array | null = null;
  let i = 0;
  while (i < text.length) {
    const ch = text[i] ?? '';
    const next = text[i + 1];
    if (ch === '\\' && next !== undefined && ESCAPABLE.includes(next)) {
      pushText(out, next);
      i += 2;
      continue;
    }
    if (ch === '{' && next === '{') {
      RECALL_AT.lastIndex = i;
      const m = RECALL_AT.exec(text);
      if (m) {
        const fallback = m[3]?.trim();
        out.push({
          type: 'recall',
          token: { kind: 'answer', fieldId: m[2] ?? '', ...(fallback ? { fallback } : {}), raw: m[0] },
        });
        i += m[0].length;
        continue;
      }
    }
    if (depth < MAX_INLINE_DEPTH && ch === '*' && next === '*') {
      const end = nextBold(i + 2);
      if (end > i + 2) {
        out.push({ type: 'bold', children: parse(text.slice(i + 2, end), depth + 1, allowLink) });
        i = end + 2;
        continue;
      }
    }
    if (depth < MAX_INLINE_DEPTH && ch === '_' && !isWordChar(text[i - 1]) && next !== undefined && next !== ' ') {
      const end = nextItalic(i + 1);
      if (end > i + 1) {
        out.push({ type: 'italic', children: parse(text.slice(i + 1, end), depth + 1, allowLink) });
        i = end + 1;
        continue;
      }
    }
    if (allowLink && depth < MAX_INLINE_DEPTH && ch === '[') {
      const close = nextLinkMid(i + 1);
      const paren = close < 0 ? -1 : nextParen(close + 2);
      brackets ??= close > i + 1 && paren > 0 ? lastBracketTable(text) : null;
      const innerBracket = brackets !== null && close > 0 && (brackets[close - 1] ?? -1) > i;
      const href = paren < 0 || innerBracket ? '' : text.slice(close + 2, paren).trim();
      if (close > i + 1 && paren > 0 && !innerBracket && isSafeLinkUrl(href)) {
        out.push({ type: 'link', href, children: parse(text.slice(i + 1, close), depth + 1, false) });
        i = paren + 1;
        continue;
      }
    }
    pushText(out, ch);
    i += 1;
  }
  return out;
}

/** Parses label / body text to inline nodes. */
export function parseInline(text: string): InlineNode[] {
  return typeof text === 'string' && text !== '' ? parse(text, 0, true) : [];
}

/** Text of nodes with empty recall tokens still marked (`EMPTY_RECALL`). */
function rawText(nodes: readonly InlineNode[], recall: (fieldId: Id) => string): string {
  let out = '';
  for (const node of nodes) {
    if (node.type === 'text') out += node.text;
    else if (node.type === 'recall') out += recall(node.token.fieldId) || node.token.fallback || EMPTY_RECALL;
    else out += rawText(node.children, recall);
  }
  return out;
}

/**
 * Plain text of nodes: markup dropped, recall tokens replaced by `recall(fieldId)` (default empty), else their
 * fallback; an empty token goes away with its separator.
 */
export function inlineToText(nodes: readonly InlineNode[], recall: (fieldId: Id) => string = () => ''): string {
  return collapseEmpty(rawText(nodes, recall));
}

/** Plain text of a markup string (for CSV headers, emails, `aria-label`s). */
export function markupToText(text: string, recall?: (fieldId: Id) => string): string {
  return inlineToText(parseInline(text), recall);
}
