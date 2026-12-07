/**
 * Uploads
 *
 * Lazy chunk. JS path: each file goes alone to `upload` (max 8 MiB per body) with progress; submit sends only upload ids.
 * Drop zones show a drag-over state; the native input under them takes the dropped files.
 */

/**
 * Internal Dependencies
 */
import type { FileSettings } from '@emforms/schema';
import { isFileAccepted, MAX_FILE_BYTES } from '@emforms/schema/client';
import { formatBytes } from '../shared/format';
import { FILENAME_HEADER, REQUEST_HEADER, TOKEN_HEADER, type UploadReply, unwrapReply } from '../shared/protocol';
import { ensureToken } from './api';
import { announce, idOf, msg, shellOf } from './dom';
import type { FormState, UploadItem } from './types';
import { setError, validateShell } from './validate';

/** True when the file passes the field's `accept` list and is not an always-refused type (schema rule). */
export function accepted(file: File, accept: readonly string[]): boolean {
  return isFileAccepted({ accept: [...accept] }, { filename: file.name, contentType: file.type });
}

/** Sends one file with progress; never throws. */
function send(
  state: FormState,
  id: string,
  item: UploadItem,
  bar: HTMLProgressElement,
  label: HTMLElement,
): Promise<void> {
  return ensureToken(state).then(
    (token) =>
      new Promise<void>((resolve) => {
        const xhr = new XMLHttpRequest();
        const q = `form=${encodeURIComponent(state.cfg.form)}&field=${encodeURIComponent(id)}`;
        xhr.open('POST', `${state.cfg.api}/upload?${q}`);
        xhr.setRequestHeader(REQUEST_HEADER, '1');
        xhr.setRequestHeader(TOKEN_HEADER, token);
        xhr.setRequestHeader(FILENAME_HEADER, encodeURIComponent(item.file.name));
        xhr.setRequestHeader('content-type', item.file.type || 'application/octet-stream');
        xhr.setRequestHeader('accept', 'application/json');
        xhr.upload.onprogress = (e) => {
          if (!e.lengthComputable) return;
          const pct = Math.round((e.loaded / e.total) * 100);
          bar.value = pct;
          label.textContent = msg(state, 'uploading', { name: item.file.name, pct });
        };
        xhr.onloadend = () => {
          item.pending = null;
          if (!item.row.isConnected) return resolve();
          let reply: UploadReply | null = null;
          try {
            reply = unwrapReply<UploadReply>(JSON.parse(xhr.responseText));
          } catch {
            reply = null;
          }
          item.id = xhr.status >= 200 && xhr.status < 300 && reply?.uploadId ? reply.uploadId : null;
          item.failed = item.id === null;
          bar.hidden = true;
          label.textContent = item.failed
            ? msg(state, 'UPLOAD_FAILED')
            : msg(state, 'uploaded', { name: item.file.name });
          announce(state, label.textContent);
          const shell = shellOf(item.row);
          if (shell) validateShell(state, shell);
          resolve();
        };
        item.row.addEventListener('emf-abort', () => xhr.abort(), { once: true });
        xhr.send(item.file);
      }),
  );
}

/** Adds one picked file: a list row with progress and a remove button, then starts the upload. */
function addFile(state: FormState, id: string, file: File, list: HTMLElement): UploadItem {
  const row = document.createElement('li');
  row.className = 'emf-file__item';
  const label = document.createElement('span');
  label.textContent = file.name;
  const size = document.createElement('small');
  size.className = 'emf-file__size';
  size.textContent = formatBytes(file.size);
  const bar = document.createElement('progress');
  bar.max = 100;
  bar.value = 0;
  bar.setAttribute('aria-hidden', 'true');
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'emf-file__remove';
  remove.dataset.emfRemove = '';
  remove.setAttribute('aria-label', msg(state, 'removeFile', { name: file.name }));
  remove.textContent = '×';
  row.append(label, size, bar, remove);
  list.append(row);
  const item: UploadItem = { file, id: null, pending: null, failed: false, row };
  if (state.opts.preview) {
    item.id = 'preview';
    bar.hidden = true;
  } else item.pending = send(state, id, item, bar, label);
  return item;
}

/** Handles a file input change: checks count, size and type, then uploads the good files. */
export function onFilesPicked(state: FormState, input: HTMLInputElement): void {
  const shell = shellOf(input);
  const list = shell?.querySelector<HTMLElement>('[data-emf-files]');
  if (!shell || !list) return;
  const id = idOf(shell);
  const settings = (state.fields.get(id)?.settings ?? {}) as Partial<FileSettings>;
  const maxBytes = Math.min(settings.maxBytes || MAX_FILE_BYTES, MAX_FILE_BYTES);
  const maxFiles = Math.max(1, settings.maxFiles || 1);
  const accept = settings.accept ?? [];
  const items = state.uploads.get(id) ?? [];
  if (maxFiles === 1) for (const old of items.splice(0)) removeRow(old);
  const kept = shell.querySelectorAll('[name^="_kept."]').length;
  let error: string | null = null;
  for (const file of Array.from(input.files ?? [])) {
    if (items.length + kept >= maxFiles) error = msg(state, 'TOO_MANY_FILES', { max: maxFiles });
    else if (file.size > maxBytes) error = msg(state, 'FILE_TOO_LARGE', { size: formatBytes(maxBytes) });
    else if (!accepted(file, accept)) error = msg(state, 'FILE_TYPE_NOT_ALLOWED');
    else items.push(addFile(state, id, file, list));
  }
  state.uploads.set(id, items);
  input.value = '';
  setError(shell, error);
  // full: the zone (and the focused input in it) goes, so focus moves to the newest file's remove button
  if (markFull(shell, items.length + kept >= maxFiles))
    list.querySelector<HTMLElement>('li:last-child button')?.focus();
}

/** Hides the drop zone while the field holds all the files it takes; returns true when it is full. */
function markFull(shell: HTMLElement, full: boolean): boolean {
  shell.toggleAttribute('data-full', full);
  return full;
}

/** Marks a drop zone while files are dragged over it (the input under it receives the drop). */
export function watchDrops(form: HTMLFormElement): void {
  for (const zone of form.querySelectorAll<HTMLElement>('[data-emf-drop]')) {
    /** Sets or clears the drag-over mark. */
    const mark = (on: boolean) => () => zone.toggleAttribute('data-over', on);
    zone.addEventListener('dragenter', mark(true));
    zone.addEventListener('dragleave', mark(false));
    zone.addEventListener('drop', mark(false));
  }
}

/** Removes a row and aborts its upload. */
function removeRow(item: UploadItem): void {
  item.row.dispatchEvent(new Event('emf-abort'));
  item.row.remove();
}

/** Handles a click on a remove button. */
export function onRemoveFile(state: FormState, button: HTMLElement): void {
  const shell = shellOf(button);
  const row = button.closest('li');
  if (!shell || !row) return;
  const id = idOf(shell);
  const items = state.uploads.get(id) ?? [];
  const index = items.findIndex((i) => i.row === row);
  const [item] = index >= 0 ? items.splice(index, 1) : [];
  if (item) removeRow(item);
  markFull(shell, false);
  shell.querySelector<HTMLInputElement>('input[type=file]')?.focus();
  if (item) announce(state, msg(state, 'fileRemoved', { name: item.file.name }));
}
