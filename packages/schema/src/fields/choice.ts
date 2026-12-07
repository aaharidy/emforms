/**
 * core/choice
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import type { Id } from '../ids';
import { MAX_CHOICE_OPTIONS } from '../limits';
import { idSchema, imageUrlSchema, labelSchema } from '../zod/primitives';

/** One option of a choice field. */
export interface ChoiceOption {
  /** Stable option id (becomes counter key `a_<fieldId>_<optionId>`). */
  id: Id;
  /** Visitor-facing label. */
  label: string;
  /** Optional image for `cards` display. */
  imageUrl?: string;
}

/** Settings of a choice field. */
export interface ChoiceSettings {
  /** How options are shown. */
  display: 'radio' | 'dropdown' | 'cards';
  /** Allow more than one answer. */
  multiple: boolean;
  /** Options in order. */
  options: ChoiceOption[];
  /** Adds an "Other" option with a text input. */
  allowOther?: boolean;
  /** Shuffle options per visitor. */
  randomize?: boolean;
  /** Min answers when `multiple`. */
  minSelected?: number;
  /** Max answers when `multiple`. */
  maxSelected?: number;
}

/** Answer: one option id, or a list when `multiple`. "Other" text is stored as `other:<text>`. */
export type ChoiceValue = string | string[];

/** Zod schema of one option. */
export const choiceOptionSchema = z.strictObject({
  id: idSchema,
  label: labelSchema,
  imageUrl: imageUrlSchema.exactOptional(),
});

/** Zod schema of `core/choice` settings. */
export const choiceSettingsSchema = z
  .strictObject({
    display: z.enum(['radio', 'dropdown', 'cards']),
    multiple: z.boolean(),
    options: z.array(choiceOptionSchema).min(1).max(MAX_CHOICE_OPTIONS),
    allowOther: z.boolean().exactOptional(),
    randomize: z.boolean().exactOptional(),
    minSelected: z.int().min(0).max(MAX_CHOICE_OPTIONS).exactOptional(),
    maxSelected: z.int().min(1).max(MAX_CHOICE_OPTIONS).exactOptional(),
  })
  .superRefine((s, ctx) => {
    const seen = new Set<string>();
    s.options.forEach((o, i) => {
      if (seen.has(o.id))
        ctx.addIssue({
          code: 'custom',
          path: ['options', i, 'id'],
          message: `Option id "${o.id}" is used twice.`,
          params: { code: 'DUPLICATE_ID' },
        });
      seen.add(o.id);
    });
    const total = s.options.length + (s.allowOther ? 1 : 0);
    if (s.minSelected !== undefined && s.maxSelected !== undefined && s.minSelected > s.maxSelected)
      ctx.addIssue({
        code: 'custom',
        path: ['minSelected'],
        message: 'minSelected must not be larger than maxSelected.',
      });
    if (s.minSelected !== undefined && s.minSelected > total)
      ctx.addIssue({
        code: 'custom',
        path: ['minSelected'],
        message: 'minSelected is larger than the number of options.',
      });
    if (!s.multiple && (s.minSelected !== undefined || s.maxSelected !== undefined))
      ctx.addIssue({ code: 'custom', path: ['multiple'], message: 'minSelected / maxSelected need multiple: true.' });
  });

/** Settings of a new choice field. */
export const CHOICE_DEFAULTS: ChoiceSettings = {
  display: 'radio',
  multiple: false,
  options: [
    { id: 'o_1', label: 'Option 1' },
    { id: 'o_2', label: 'Option 2' },
  ],
};
