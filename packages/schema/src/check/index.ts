/**
 * Semantic Checks Barrel
 *
 * Pure checks run after the Zod shape check. The builder may run them live (no Zod needed).
 */

/**
 * Internal Dependencies
 */
import type { FormDefinition } from '../types/form';
import type { FormSettings } from '../types/settings';
import { type CheckIssue, createContext, type FieldTypeInfo } from './context';
import { checkRules } from './rules';
import { checkSettings } from './settings';
import { checkStructure } from './structure';
import { checkI18n, checkRecall } from './texts';

export {
  type CheckContext,
  type CheckIssue,
  createContext,
  type FieldTypeInfo,
  type IssueLevel,
  issue,
} from './context';

/** Every semantic issue of a shape-valid definition. */
export function checkDefinition(
  definition: FormDefinition,
  fieldTypes?: Readonly<Record<string, FieldTypeInfo>>,
): CheckIssue[] {
  const ctx = createContext(definition, fieldTypes);
  return [...checkStructure(ctx), ...checkRules(ctx), ...checkRecall(ctx), ...checkI18n(ctx)];
}

/** Every semantic issue of shape-valid settings against their definition. */
export function checkFormSettings(
  settings: FormSettings,
  definition: FormDefinition,
  fieldTypes?: Readonly<Record<string, FieldTypeInfo>>,
): CheckIssue[] {
  return checkSettings(createContext(definition, fieldTypes), settings);
}
