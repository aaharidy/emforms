/**
 * core/file Renderer
 */

/**
 * Internal Dependencies
 */
import type { FileSettings } from '@emforms/schema';
import { MAX_FILE_BYTES } from '@emforms/schema/client';
import { formatBytes } from '../../shared/format';
import { FORM_FIELDS } from '../../shared/protocol';
import { type CoreFieldContext, describedByWith } from '../context';
import { controlAttrs, renderFieldShell } from '../field-shell';
import { h, type Html, raw } from '../html';
import type { TextSource } from '../i18n';

/** Types that are always refused, whatever the field allows. */
const ACTIVE_TYPES = /svg|html|xml|javascript|ecmascript|^\.(svgz?|html?|xhtml|xml|js|mjs)$/i;

/** Short names visitors know, for MIME subtypes that are long or odd. */
const KNOWN: Readonly<Record<string, string>> = {
  jpeg: 'JPG',
  msword: 'DOC',
  'vnd.openxmlformats-officedocument.wordprocessingml.document': 'DOCX',
  'vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'XLSX',
  'vnd.ms-excel': 'XLS',
  plain: 'TXT',
};

/** Upload icon (decorative). */
const ICON = raw(
  '<svg class="emf-drop__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 15V4m0 0L7.5 8.5M12 4l4.5 4.5M5 14v4.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V14"/></svg>',
);

/** Allowed `accept` entries without active types. */
export function safeAccept(accept: readonly string[] | undefined): string[] {
  return (accept ?? []).map((a) => a.trim()).filter((a) => a && !ACTIVE_TYPES.test(a));
}

/** "PDF, PNG or JPG" from an accept list (`.pdf`, `image/png`, `image/*`...), in the form's language. */
export function fileKinds(accept: readonly string[], text: TextSource): string {
  const names = new Set<string>();
  for (const a of accept) {
    const [top, sub = ''] = a.toLowerCase().split('/');
    if (a.startsWith('.')) names.add(KNOWN[a.slice(1).toLowerCase()] ?? a.slice(1).toUpperCase());
    else if (sub === '*') {
      const kind = { image: 'fileImages', video: 'fileVideos', audio: 'fileAudio' }[top ?? ''] as
        | 'fileImages'
        | 'fileVideos'
        | 'fileAudio'
        | undefined;
      names.add(kind ? text.msg(kind) : a);
    } else names.add(KNOWN[sub] ?? sub.toUpperCase());
  }
  const list = [...names];
  try {
    return new Intl.ListFormat(text.lang, { type: 'disjunction' }).format(list);
  } catch {
    return list.join(', ');
  }
}

/** Renders a drop zone over the native file input, the limits line, kept files and the upload list. */
export function renderFileField(ctx: CoreFieldContext<FileSettings>): Html {
  const s = ctx.field.settings;
  const maxBytes = Math.min(s.maxBytes || MAX_FILE_BYTES, MAX_FILE_BYTES);
  const maxFiles = Math.max(1, s.maxFiles || 1);
  const accept = safeAccept(s.accept);
  const hintId = `${ctx.inputId}-limit`;
  const size = formatBytes(maxBytes);
  const limits = accept.length
    ? ctx.text.msg('fileHint', { types: fileKinds(accept, ctx.text), size })
    : ctx.text.msg('fileHintAny', { size });
  const lead = ctx.text.msg(maxFiles > 1 ? 'filesDrop' : 'fileDrop');
  const kept = ctx.keptFiles.map(
    (f) =>
      h`<li class="emf-file__item">${ctx.text.msg('fileKept', { name: f.filename })}<input type="hidden" name="${FORM_FIELDS.kept}${ctx.field.id}" value="${f.uploadId}"></li>`,
  );
  const required = ctx.requiredAttr && ctx.keptFiles.length === 0;
  const attrs = controlAttrs({ ...ctx, requiredAttr: required }, describedByWith(ctx, hintId));
  const input = h`<input class="emf-file" type="file" ${attrs}${accept.length ? h` accept="${accept.join(',')}"` : ''}${maxFiles > 1 ? h` multiple` : ''} data-max-bytes="${maxBytes}" data-max-files="${maxFiles}">`;
  const zone = h`<div class="emf-drop" data-emf-drop>${ICON}<p class="emf-drop__text"><span class="emf-drop__lead" aria-hidden="true">${lead}</span><span class="emf-drop__hint" id="${hintId}">${limits}</span></p>${input}</div>`;
  const list = h`<ul class="emf-file__list" data-emf-files>${kept}</ul>`;
  return renderFieldShell(ctx, h`${zone}${list}`, { className: 'emf-file-field' });
}
