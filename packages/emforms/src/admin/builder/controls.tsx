/**
 * Setting Controls
 *
 * Small labelled inputs for settings panels: text, number, select, switch. Native inputs with the Kumo look; selects are Kumo.
 */

/**
 * External Dependencies
 */
import { Switch } from '@cloudflare/kumo';
import { type ReactElement, type ReactNode, useId } from 'react';

/**
 * Internal Dependencies
 */
import { SelectField } from '@/admin/components';

/** Shared props of every control. */
interface BaseProps {
  /** Visible label. */
  label: string;
  /** Help text under the input. */
  help?: string | undefined;
  /** Error text (replaces help, marks the input invalid). */
  error?: string | null | undefined;
  /** Read-only. */
  disabled?: boolean | undefined;
  /** Test id. */
  testId?: string | undefined;
}

/** Help or error line, linked with `aria-describedby`. */
function Hint({
  id,
  help,
  error,
}: {
  id: string;
  help?: string | undefined;
  error?: string | null | undefined;
}): ReactElement | null {
  if (error) {
    return (
      <span id={id} className="emf-admin-error-text">
        {error}
      </span>
    );
  }
  return help ? (
    <span id={id} className="emf-admin-help">
      {help}
    </span>
  ) : null;
}

/** Text input or text area. */
export function TextControl(
  props: BaseProps & {
    value: string;
    onChange: (v: string) => void;
    placeholder?: string;
    multiline?: boolean;
    maxLength?: number;
    mono?: boolean;
    extra?: ReactNode;
    onBlur?: () => void;
  },
): ReactElement {
  const id = useId();
  const hint = `${id}-hint`;
  const common = {
    id,
    className: `emf-admin-input${props.mono ? ' emf-admin-input--mono' : ''}`,
    value: props.value,
    placeholder: props.placeholder,
    maxLength: props.maxLength,
    disabled: props.disabled,
    'aria-invalid': props.error ? true : undefined,
    'aria-describedby': props.help || props.error ? hint : undefined,
    'data-testid': props.testId,
    onBlur: props.onBlur,
  };
  return (
    <div className="emf-admin-field">
      <div className="emf-admin-field__head">
        <label htmlFor={id} className="emf-admin-label">
          {props.label}
        </label>
        {props.extra}
      </div>
      {props.multiline ? (
        <textarea {...common} rows={3} onChange={(e) => props.onChange(e.currentTarget.value)} />
      ) : (
        <input {...common} type="text" onChange={(e) => props.onChange(e.currentTarget.value)} />
      )}
      <Hint id={hint} help={props.help} error={props.error} />
    </div>
  );
}

/** Number input; empty means unset. */
export function NumberControl(
  props: BaseProps & {
    value: number | undefined;
    onChange: (v: number | undefined) => void;
    min?: number;
    max?: number;
    step?: number;
  },
): ReactElement {
  const id = useId();
  return (
    <div className="emf-admin-field">
      <label htmlFor={id} className="emf-admin-label">
        {props.label}
      </label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        className="emf-admin-input emf-admin-input--num"
        value={props.value ?? ''}
        min={props.min}
        max={props.max}
        step={props.step}
        disabled={props.disabled}
        aria-describedby={props.help ? `${id}-hint` : undefined}
        data-testid={props.testId}
        onChange={(e) => {
          const raw = e.currentTarget.value;
          const n = Number(raw);
          props.onChange(raw === '' || !Number.isFinite(n) ? undefined : n);
        }}
      />
      <Hint id={`${id}-hint`} help={props.help} error={props.error} />
    </div>
  );
}

/** Kumo select with the same label and hint as the other controls. */
export function SelectControl<V extends string>(
  props: BaseProps & { value: V; onChange: (v: V) => void; options: ReadonlyArray<{ value: V; label: string }> },
): ReactElement {
  const id = useId();
  return (
    <div className="emf-admin-field">
      <span id={`${id}-label`} className="emf-admin-label">
        {props.label}
      </span>
      <SelectField<V>
        label={props.label}
        labelledBy={`${id}-label`}
        value={props.value}
        disabled={props.disabled ?? false}
        describedBy={props.help || props.error ? `${id}-hint` : undefined}
        invalid={Boolean(props.error)}
        {...(props.testId ? { testId: props.testId } : {})}
        onChange={props.onChange}
        options={props.options}
      />
      <Hint id={`${id}-hint`} help={props.help} error={props.error} />
    </div>
  );
}

/** Kumo switch with help text. */
export function SwitchControl(props: BaseProps & { checked: boolean; onChange: (v: boolean) => void }): ReactElement {
  return (
    <div className="emf-admin-field emf-admin-field--switch">
      <Switch
        label={props.label}
        checked={props.checked}
        disabled={props.disabled ?? false}
        onCheckedChange={(v: boolean) => props.onChange(v)}
        data-testid={props.testId}
      />
      {props.help ? <span className="emf-admin-help">{props.help}</span> : null}
    </div>
  );
}
