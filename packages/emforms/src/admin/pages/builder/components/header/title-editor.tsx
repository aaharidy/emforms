/**
 * Title Editor
 *
 * The form title as the page `h1`; a pencil button turns it into an input (Enter saves, Esc cancels).
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { PencilSimple } from '@phosphor-icons/react';
import { type KeyboardEvent, type ReactElement, useState } from 'react';

/**
 * Internal Dependencies
 */
import { t } from '@/admin/lib/i18n';
import { useBuilder } from '../../context';

/** Renders the title or the rename input. */
export function TitleEditor(): ReactElement {
  const { state, dispatch, readOnly } = useBuilder();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(state.title);
  /** Saves a non-empty title. */
  const commit = (): void => {
    const next = value.trim();
    if (next && next !== state.title) dispatch({ type: 'setTitle', title: next });
    setEditing(false);
  };
  /** Enter saves, Escape cancels. */
  const onKey = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Enter') commit();
    if (e.key === 'Escape') {
      setValue(state.title);
      setEditing(false);
    }
  };
  if (editing) {
    return (
      <input
        className="emf-admin-input emf-admin-title-input"
        aria-label={t('builder.renameLabel')}
        value={value}
        maxLength={200}
        // biome-ignore lint/a11y/noAutofocus: opened by the rename button on purpose
        autoFocus
        onChange={(e) => setValue(e.currentTarget.value)}
        onBlur={commit}
        onKeyDown={onKey}
      />
    );
  }
  return (
    <span className="emf-admin-title">
      {state.title}
      {!readOnly ? (
        <Button
          variant="ghost"
          size="base"
          shape="square"
          aria-label={t('builder.rename')}
          onClick={() => {
            setValue(state.title);
            setEditing(true);
          }}
        >
          <PencilSimple size={16} aria-hidden="true" />
        </Button>
      ) : null}
    </span>
  );
}

export default TitleEditor;
