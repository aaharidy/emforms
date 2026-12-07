/**
 * Logic Rule Types
 *
 * A typed AST, evaluated only by `@emforms/schema/logic` (client, server and builder preview).
 */

/**
 * Internal Dependencies
 */
import type { Id } from '../ids';

/** Literal value an operand may hold. */
export type LiteralValue = string | number | boolean | string[];

/** One side of a comparison: a field answer, a literal, or an add-on variable. */
export type Operand =
  | {
      /** Answer of this field id. */
      field: Id;
    }
  | {
      /** Fixed value. */
      value: LiteralValue;
    }
  | {
      /** Add-on variable (Pro calculations, v1.1). Free has no resolver, so it reads as empty. */
      var: string;
    };

/** Comparison operators. */
export const LOGIC_OPS = ['eq', 'neq', 'in', 'gt', 'gte', 'lt', 'lte', 'contains', 'filled', 'empty'] as const;

/** One comparison operator. */
export type LogicOp = (typeof LOGIC_OPS)[number];

/** One comparison. `right` is unused by `filled` and `empty`. */
export interface Comparison {
  /** Operator. */
  op: LogicOp;
  /** Left operand (usually a field). */
  left: Operand;
  /** Right operand (omitted for `filled` / `empty`). */
  right?: Operand;
}

/** A condition tree. */
export type Condition =
  | {
      /** True when every child is true (empty = true). */
      all: Condition[];
    }
  | {
      /** True when any child is true (empty = false). */
      any: Condition[];
    }
  | {
      /** Negation. */
      not: Condition;
    }
  | Comparison;

/** What a rule does when its condition holds. */
export type LogicAction =
  | {
      /** Shows a field that is `hiddenByDefault`. */
      show: Id;
    }
  | {
      /** Hides a field (its answer is ignored on the server). */
      hide: Id;
    }
  | {
      /** After question `at`, jumps to a field id (its page in classic mode) or to the end. */
      jump: Id | 'end';
    }
  | {
      /** Picks the ending; with `at` the form also ends after that question. */
      ending: Id;
    };

/** One logic rule. Rules run in list order. */
export interface LogicRule {
  /** Stable rule id. */
  id: Id;
  /** Builder-only label ("Skip pricing for students"); missing = "Rule N". */
  name?: string;
  /** `false` = switched off: never runs and never blocks publishing. Missing = on. */
  enabled?: boolean;
  /**
   * Question after which a `jump` / `ending` rule is checked ("check after question X").
   * Needed by jump rules at publish; an ending rule without it is checked at submit. Ignored by show/hide.
   */
  at?: Id;
  /** Condition that must hold. */
  when: Condition;
  /** Actions applied when it holds. */
  then: LogicAction[];
}
