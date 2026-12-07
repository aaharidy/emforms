/**
 * Recall Picker
 *
 * "Insert answer": lists only earlier questions and inserts `{{answer:<id>}}` into the question text.
 */

/**
 * External Dependencies
 */
import { Button, Popover } from '@cloudflare/kumo';
import { BracketsCurly } from '@phosphor-icons/react';
import { type ReactElement, useState } from 'react';

/**
 * Internal Dependencies
 */
import type { Field } from '@emforms/schema';
import { SpineChip } from '@/admin/components';
import { t } from '@/admin/lib/i18n';
import { answerFields, spineNumbers } from '@/admin/lib/spine';
import { defined } from '@/admin/lib/props';

/**
 * Recall Picker Props
 */
export interface RecallPickerProps {
  /**
   * All fields of the draft.
   */
  fields: readonly Field[];

  /**
   * The field being edited (only questions before it are offered).
   */
  fieldId: string;

  /**
   * Inserts a token.
   */
  onInsert: (token: string) => void;
}

/** Renders the button and its popover list. */
export function RecallPicker({ fields, fieldId, onInsert }: RecallPickerProps): ReactElement {
  const [open, setOpen] = useState(false);
  const index = fields.findIndex((f) => f.id === fieldId);
  const earlier = answerFields(fields.slice(0, Math.max(index, 0)));
  const numbers = spineNumbers(fields);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        render={(props) => (
          <Button {...defined(props)} variant="ghost" size="base" icon={<BracketsCurly size={14} aria-hidden="true" />}>
            {t('recall.insert')}
          </Button>
        )}
      />
      <Popover.Content>
        <Popover.Title className="emf-admin-label">{t('recall.title')}</Popover.Title>
        {earlier.length ? (
          <ul className="emf-admin-recall">
            {earlier.map((f) => {
              const num = numbers.get(f.id) ?? '';
              return (
                <li key={f.id}>
                  <button
                    type="button"
                    className="emf-admin-recall__item"
                    aria-label={t('recall.pick', { num, label: f.label })}
                    onClick={() => {
                      onInsert(`{{answer:${f.id}}}`);
                      setOpen(false);
                    }}
                  >
                    <SpineChip label={num} />
                    <span>{f.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="emf-admin-muted">{t('recall.none')}</p>
        )}
      </Popover.Content>
    </Popover>
  );
}

export default RecallPicker;
