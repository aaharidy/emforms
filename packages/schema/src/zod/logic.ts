/**
 * Logic Zod Schemas
 *
 * Shapes only. Unfinished comparisons (no `right`, an empty pick) pass here; the semantic check reports them.
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { MAX_RULE_ACTIONS, MAX_RULE_NAME_CHARS } from '../limits';
import type { Condition, LogicAction, LogicRule, Operand } from '../types/logic';
import { LOGIC_OPS } from '../types/logic';
import { idSchema, textSchema } from './primitives';

/** A question or ending id; empty while the builder's pick is not made yet (a "Not finished" rule, blocked at publish). */
const pickSchema = z.union([idSchema, z.literal('')]);

/** Literal value of an operand. */
export const literalSchema = z.union([
  z.string().max(1000),
  z.number(),
  z.boolean(),
  z.array(z.string().max(1000)).max(200),
]);

/** One operand: a field answer, a fixed value, or an add-on variable. */
export const operandSchema: z.ZodType<Operand> = z.union([
  z.strictObject({ field: pickSchema }),
  z.strictObject({ value: literalSchema }),
  z.strictObject({
    var: z
      .string()
      .regex(/^[a-z][a-z0-9_.]{0,63}$/)
      .describe('Add-on variable (v1.1). Reads as empty in Free.'),
  }),
]);

/** One comparison. */
export const comparisonSchema = z.strictObject({
  op: z.enum(LOGIC_OPS),
  left: operandSchema,
  right: operandSchema.exactOptional().describe('Not used by filled / empty.'),
});

/** A condition tree (recursive). */
export const conditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.strictObject({ all: z.array(conditionSchema).describe('True when every child is true.') }),
    z.strictObject({ any: z.array(conditionSchema).describe('True when any child is true.') }),
    z.strictObject({ not: conditionSchema }),
    comparisonSchema,
  ]),
);

/** One action. */
export const actionSchema: z.ZodType<LogicAction> = z.union([
  z.strictObject({ show: pickSchema }),
  z.strictObject({ hide: pickSchema }),
  z.strictObject({ jump: z.union([pickSchema, z.literal('end')]) }),
  z.strictObject({ ending: pickSchema }),
]);

/** One rule. */
export const logicRuleSchema: z.ZodType<LogicRule> = z.strictObject({
  id: idSchema,
  name: textSchema(MAX_RULE_NAME_CHARS).exactOptional().describe('Builder-only label; missing = "Rule N".'),
  enabled: z.boolean().exactOptional().describe('false = switched off (never runs). Missing = on.'),
  at: idSchema.exactOptional().describe('Question after which a Jump to / Go to ending rule is checked.'),
  when: conditionSchema,
  then: z.array(actionSchema).max(MAX_RULE_ACTIONS),
});
