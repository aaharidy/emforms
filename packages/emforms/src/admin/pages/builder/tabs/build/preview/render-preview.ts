/**
 * Preview Render
 *
 * The draft through the real `renderForm()` (same HTML as visitors get), then builder marks on the field shells.
 */

/**
 * Internal Dependencies
 */
import type { Field, FormDefinition, FormRevision } from '@emforms/schema';
import { renderForm } from '@emforms/render/ssr';

/** Preview options. */
export interface PreviewOptions {
  /** Display mode. */
  mode: 'classic' | 'conversational';
  /** Fields that `evaluateForm` reports as not visible with no answers (marked with the tag). */
  hidden: ReadonlySet<string>;
  /** "Hidden by logic" tag text. */
  hiddenTag: string;
}

/** Spam flags for the preview revision; the runtime skips Turnstile and sending in preview mode. */
const PREVIEW_SPAM = { turnstile: false, honeypot: true, minFillMs: 0 } as const;

/** Fields shown one per screen in conversational mode. */
export function conversationalSteps(def: FormDefinition): Field[] {
  return def.fields.filter((f) => f.type !== 'core/page_break' && f.type !== 'core/hidden');
}

/** Wraps the draft as an unpublished revision for `renderForm`. */
function previewRevision(def: FormDefinition): FormRevision {
  return {
    schemaVersion: 1,
    formId: 'preview',
    rev: 0,
    createdAt: new Date(0).toISOString(),
    definition: def,
    spam: { ...PREVIEW_SPAM },
  };
}

/** Renders the draft HTML for the shadow root (no token: the preview never sends). */
export function renderPreview(def: FormDefinition, opts: PreviewOptions): string {
  return renderForm(previewRevision(def), { token: null, mode: opts.mode, instance: 'preview' }).html;
}

/** Tags the shells that start hidden by logic, so a selected one can show with "Hidden by logic". */
export function markHidden(root: ParentNode, opts: PreviewOptions): void {
  for (const shell of root.querySelectorAll<HTMLElement>('[data-field]')) {
    const id = shell.getAttribute('data-field') ?? '';
    if (opts.hidden.has(id)) shell.setAttribute('data-emf-tag', opts.hiddenTag);
    else shell.removeAttribute('data-emf-tag');
  }
}

/** Swaps the form for its first ending, the way the runtime does after a send (answers read as empty). */
export function showEndingPreview(root: ParentNode): void {
  const form = root.querySelector<HTMLFormElement>('form[data-emf]');
  const tpl = form?.querySelector<HTMLTemplateElement>('template[data-emf-ending]');
  if (!form || !tpl) return;
  const view = tpl.content.cloneNode(true) as DocumentFragment;
  for (const el of view.querySelectorAll<HTMLElement>('[data-emf-recall]'))
    el.textContent = el.dataset.emfFallback ?? '';
  form.replaceChildren(view);
  form.classList.add('emf--done');
}

/** Marks the selected shell and clears the old mark. */
export function markSelected(root: ParentNode, selectedId: string | null): HTMLElement | null {
  for (const el of root.querySelectorAll('[data-selected]')) el.removeAttribute('data-selected');
  if (!selectedId) return null;
  const shell = root.querySelector<HTMLElement>(`[data-field="${CSS.escape(selectedId)}"]`);
  shell?.setAttribute('data-selected', 'true');
  return shell;
}
