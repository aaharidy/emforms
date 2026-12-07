/**
 * Entries Tools
 *
 * The header tools row: folders, starred filter, date range, Empty spam/trash and the shortcuts button.
 */

/**
 * External Dependencies
 */
import { Button, Switch } from '@cloudflare/kumo';
import { Keyboard } from '@phosphor-icons/react';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import { Segmented, SelectField } from '@/admin/components';
import type { Folder } from '@/admin/lib/api';
import { formatNumber } from '@/admin/lib/format';
import { t } from '@/admin/lib/i18n';
import { RANGES, type RangeKey } from '../use-entries';

/**
 * Entries Tools Props
 */
export interface EntriesToolsProps {
  /**
   * Folder shown.
   */
  folder: Folder;

  /**
   * Date range.
   */
  range: RangeKey;

  /**
   * Starred filter on.
   */
  starred: boolean;

  /**
   * Folder counts, once loaded.
   */
  counts: { inbox: number; spam: number; trash: number } | undefined;

  /**
   * The user may delete entries.
   */
  canDelete: boolean;

  /**
   * Changes the query.
   */
  onQuery: (patch: Record<string, string | null>) => void;

  /**
   * Asks to empty the folder.
   */
  onEmpty: (folder: 'spam' | 'trash') => void;

  /**
   * Shows the shortcuts.
   */
  onKeys: () => void;
}

/** Renders the tools row. */
export function EntriesTools(props: EntriesToolsProps): ReactElement {
  const { folder, range, starred, counts } = props;
  const count = (n: number | undefined) => (n === undefined ? undefined : formatNumber(n));
  return (
    <>
      <Segmented
        label={t('entries.folders')}
        value={folder}
        onChange={(f) => props.onQuery({ folder: f === 'inbox' ? null : f, entry: null })}
        testId="emforms-folder"
        options={[
          { value: 'inbox', label: t('entries.folder.inbox'), count: count(counts?.inbox) },
          { value: 'spam', label: t('entries.folder.spam'), count: count(counts?.spam) },
          { value: 'trash', label: t('entries.folder.trash'), count: count(counts?.trash) },
        ]}
      />
      <div className="emf-admin-ph__end">
        <Switch
          label={t('entries.starredOnly')}
          checked={starred}
          onCheckedChange={(on: boolean) => props.onQuery({ starred: on ? '1' : null })}
        />
        <SelectField
          label={t('entries.range')}
          value={range}
          onChange={(r) => props.onQuery({ range: r === '30' ? null : r })}
          testId="emforms-range"
          options={RANGES.map((r) => ({ value: r, label: t(`entries.range.${r}`) }))}
        />
        {folder !== 'inbox' && props.canDelete ? (
          <Button variant="secondary-destructive" onClick={() => props.onEmpty(folder)}>
            {folder === 'spam' ? t('entries.emptySpam') : t('entries.emptyTrash')}
          </Button>
        ) : null}
        <Button
          variant="ghost"
          shape="square"
          aria-label={t('entries.keys')}
          title={t('entries.keys')}
          onClick={props.onKeys}
          data-testid="emforms-keys-button"
        >
          <Keyboard size={18} aria-hidden="true" />
        </Button>
      </div>
    </>
  );
}

export default EntriesTools;
