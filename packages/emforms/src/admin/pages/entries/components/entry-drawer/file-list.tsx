/**
 * Entry File List
 *
 * The entry's private files with a Download button each (fetch + Blob through `entries/file`).
 */

/**
 * External Dependencies
 */
import { Button } from '@cloudflare/kumo';
import { DownloadSimple, File as FileIcon } from '@phosphor-icons/react';
import { useMutation } from '@tanstack/react-query';
import type { ReactElement } from 'react';

/**
 * Internal Dependencies
 */
import type { EntryFile } from '@emforms/schema';
import { ApiError, downloadEntryFile } from '@/admin/lib/api';
import { downloadBlob } from '@/admin/lib/download';
import { formatBytes } from '@/admin/lib/format';
import { t } from '@/admin/lib/i18n';

/**
 * File List Props
 */
export interface FileListProps {
  /**
   * Entry id.
   */
  entryId: string;

  /**
   * Files on the entry.
   */
  files: readonly EntryFile[];
}

/** One file row with its own download state. */
function FileRow({ entryId, file }: { entryId: string; file: EntryFile }): ReactElement {
  const download = useMutation({
    mutationFn: () => downloadEntryFile(entryId, file.key),
    onSuccess: (blob) => downloadBlob(file.filename, blob),
  });
  const error = download.error;
  return (
    <li className="emf-admin-list__row emf-admin-list__row--wrap" data-testid="emforms-file-row">
      <span>
        <FileIcon size={16} aria-hidden="true" /> {file.filename}
      </span>
      <span className="emf-admin-row-actions">
        <span className="emf-admin-muted">{formatBytes(file.size)}</span>
        <Button
          variant="secondary"
          size="base"
          icon={<DownloadSimple size={16} aria-hidden="true" />}
          aria-label={t('drawer.file.downloadName', { name: file.filename })}
          disabled={download.isPending}
          onClick={() => download.mutate()}
        >
          {download.isPending ? t('drawer.file.downloading') : t('drawer.file.download')}
        </Button>
      </span>
      {error ? (
        <p className="emf-admin-error-text" role="alert">
          {t('drawer.file.error', {
            name: file.filename,
            message: error instanceof ApiError ? error.message : t('drawer.file.errorNetwork'),
          })}
        </p>
      ) : null}
    </li>
  );
}

/** Renders the files section. */
export function FileList({ entryId, files }: FileListProps): ReactElement {
  return (
    <section aria-labelledby="emf-drawer-files">
      <h3 id="emf-drawer-files" className="emf-admin-section-label">
        {t('drawer.files')}
      </h3>
      <ul className="emf-admin-list">
        {files.map((f) => (
          <FileRow key={f.key} entryId={entryId} file={f} />
        ))}
      </ul>
      <p className="emf-admin-help">{t('drawer.files.note')}</p>
    </section>
  );
}
