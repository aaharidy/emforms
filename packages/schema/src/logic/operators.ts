/**
 * Logic Operators
 *
 * Value comparisons used by conditions. Total functions: odd inputs give false, never a throw.
 */

/**
 * Internal Dependencies
 */
import type { LogicOp } from '../types/logic';

/** A value an operand can produce (answers may also hold file refs). */
export type OperandValue = string | number | boolean | readonly unknown[] | null | undefined;

/** Operators that take no right operand. */
export const UNARY_OPS: readonly LogicOp[] = ['filled', 'empty'];

/** True when the value counts as "no answer". */
export function isEmptyValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (typeof value === 'number') return !Number.isFinite(value);
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

/** Number from a number or a numeric string, else null. */
export function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const t = value.trim();
    if (t === '' || !/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(t)) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/** Boolean from a boolean or `true` / `false` text, else null. */
function toBoolean(value: unknown): boolean | null {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const t = value.trim().toLowerCase();
    if (t === 'true') return true;
    if (t === 'false') return false;
  }
  return null;
}

/** Equality of two scalars: numbers by value, booleans by truth, text case-insensitive and trimmed. */
export function scalarEquals(a: unknown, b: unknown): boolean {
  if (isEmptyValue(a) || isEmptyValue(b)) return false;
  if (typeof a === 'boolean' || typeof b === 'boolean') {
    const x = toBoolean(a);
    return x !== null && x === toBoolean(b);
  }
  if (typeof a === 'number' || typeof b === 'number') {
    const x = toNumber(a);
    return x !== null && x === toNumber(b);
  }
  if (typeof a === 'string' && typeof b === 'string') return a.trim().toLowerCase() === b.trim().toLowerCase();
  return false;
}

/** Scalars of a value: arrays as-is, a scalar as a one-item list. */
function asList(value: unknown): readonly unknown[] {
  if (Array.isArray(value)) return value;
  return isEmptyValue(value) ? [] : [value];
}

/** `eq`: lists compare as sets; a list equals a scalar when it holds it. */
function equals(left: unknown, right: unknown): boolean {
  if (Array.isArray(left) && Array.isArray(right)) {
    if (left.length === 0 || left.length !== right.length) return false;
    return (
      left.every((l) => right.some((r) => scalarEquals(l, r))) &&
      right.every((r) => left.some((l) => scalarEquals(l, r)))
    );
  }
  if (Array.isArray(left)) return left.some((l) => scalarEquals(l, right));
  if (Array.isArray(right)) return right.length === 1 && scalarEquals(left, right[0]);
  return scalarEquals(left, right);
}

/** Ordering of two values: numbers, or ISO dates of the same kind; null when not comparable. */
function order(left: unknown, right: unknown): number | null {
  const a = toNumber(left);
  const b = toNumber(right);
  if (a !== null && b !== null) return a - b;
  if (typeof left === 'string' && typeof right === 'string' && isDateLike(left) && isDateLike(right)) {
    return left < right ? -1 : left > right ? 1 : 0;
  }
  return null;
}

/** `YYYY-MM-DD` with an optional `THH:mm...` part. */
function isDateLike(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}.*)?$/.test(value);
}

/** `contains`: text holds the substring (case-insensitive), or a list holds the value. */
function contains(left: unknown, right: unknown): boolean {
  if (isEmptyValue(right)) return false;
  if (Array.isArray(left)) return asList(right).every((r) => left.some((l) => scalarEquals(l, r)));
  if (typeof left === 'string' && (typeof right === 'string' || typeof right === 'number')) {
    return left.toLowerCase().includes(String(right).trim().toLowerCase());
  }
  return false;
}

/** Applies one operator. Unknown operators are false. */
export function applyOperator(op: LogicOp, left: unknown, right: unknown): boolean {
  switch (op) {
    case 'filled':
      return !isEmptyValue(left);
    case 'empty':
      return isEmptyValue(left);
    case 'eq':
      return equals(left, right);
    case 'neq':
      return !equals(left, right);
    case 'in':
      return asList(left).some((l) => asList(right).some((r) => scalarEquals(l, r)));
    case 'contains':
      return contains(left, right);
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      const cmp = order(left, right);
      if (cmp === null) return false;
      if (op === 'gt') return cmp > 0;
      if (op === 'gte') return cmp >= 0;
      if (op === 'lt') return cmp < 0;
      return cmp <= 0;
    }
    default:
      return false;
  }
}
