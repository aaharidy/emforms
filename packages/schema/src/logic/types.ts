/**
 * Logic Evaluator Contract
 */

/**
 * Internal Dependencies
 */
import type { Id } from '../ids';
import type { Answers } from '../types/entry';
import type { FormDefinition } from '../types/form';
import type { VarResolver } from './condition';

/** Input of one evaluation. */
export interface LogicInput {
  /** Public definition. */
  definition: FormDefinition;
  /** Current answers by field id. */
  answers: Readonly<Answers>;
  /** Optional add-on variable resolver; receives only the answers known so far. */
  resolveVar?: VarResolver;
}

/** Result of one evaluation. */
export interface LogicState {
  /** Fields visible now (in field order): shown by show/hide and not skipped by a jump. */
  visible: ReadonlySet<Id>;
  /** Visible fields that are required now (never statements, page breaks or hidden fields). */
  required: ReadonlySet<Id>;
  /** Jump that fires when leaving question `at` (`end` = submit). Only visible `at` questions. */
  jumps: ReadonlyMap<Id, Id | 'end'>;
  /** Ending chosen by rules, or null for the default (first) ending. */
  ending: Id | null;
  /** Fields passed over by a jump that fired. */
  skipped: ReadonlySet<Id>;
  /** Question after which the form ends early (classic mode: at the end of its page), or null. */
  endsAfter: Id | null;
}

/** Signature of the evaluator: pure, no I/O, no clock. */
export type EvaluateForm = (input: LogicInput) => LogicState;
