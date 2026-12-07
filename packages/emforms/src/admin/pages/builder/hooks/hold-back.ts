/**
 * Hold Back
 *
 * When the server refuses a draft save, the refused pieces (one question, one rule, one add-on's settings) go back to
 * their last saved copy in the request and stay on screen with a warning, so every other edit is still saved.
 */

/**
 * Internal Dependencies
 */
import type { FormDefinition, FormSettings } from '@emforms/schema';
import type { ApiPathError, SaveDraftInput } from '@/admin/lib/api';

/** Lists of the definition whose items have ids. */
const ID_LISTS = ['fields', 'logic', 'endings'] as const;

/** One list of the definition. */
type IdList = (typeof ID_LISTS)[number];

/** Result of holding pieces back. */
export interface HeldPayload {
  /** The request with the refused pieces replaced. */
  payload: SaveDraftInput;
  /** The problems that were held back (shown as "not saved yet"). */
  held: ApiPathError[];
}

/** Replaces one item of an id list with its saved copy, or drops it when it was never saved. */
function holdItem<T extends { id: string }>(list: readonly T[], saved: readonly T[], index: number): T[] | null {
  const item = list[index];
  if (!item) return null;
  const copy = saved.find((x) => x.id === item.id);
  return copy ? list.map((x, i) => (i === index ? copy : x)) : list.filter((_, i) => i !== index);
}

/** Holds back one definition path; null when it cannot be narrowed. */
function holdDraft(draft: FormDefinition, saved: FormDefinition, parts: string[]): FormDefinition | null {
  const [head, index] = parts;
  if (!head) return null;
  if ((ID_LISTS as readonly string[]).includes(head)) {
    const key = head as IdList;
    const i = Number(index);
    const list = Number.isInteger(i)
      ? holdItem<{ id: string }>(draft[key], saved[key], i)
      : (saved[key] as Array<{ id: string }>);
    if (!list || (key === 'endings' && list.length === 0)) return { ...draft, [key]: saved[key] };
    return { ...draft, [key]: list };
  }
  if (head in saved) return { ...draft, [head]: saved[head as keyof FormDefinition] };
  const { [head as keyof FormDefinition]: _drop, ...rest } = draft;
  return rest as FormDefinition;
}

/** Holds back one settings path (`ext.<addon>` per add-on, else the whole top-level key). */
function holdSettings(settings: FormSettings, saved: FormSettings, parts: string[]): FormSettings | null {
  const [head, sub] = parts;
  if (!head) return null;
  if (head === 'ext' && sub) {
    const ext = { ...(settings.ext ?? {}) };
    const before = saved.ext?.[sub];
    if (before === undefined) delete ext[sub];
    else ext[sub] = before;
    return { ...settings, ext };
  }
  const key = head as keyof FormSettings;
  if (key in saved) return { ...settings, [key]: saved[key] };
  const { [key]: _drop, ...rest } = settings;
  return rest as FormSettings;
}

/** Holds back every refused piece; null when one of them cannot be narrowed (a real failure). */
export function holdBack(
  payload: SaveDraftInput,
  saved: SaveDraftInput,
  errors: readonly ApiPathError[],
): HeldPayload | null {
  if (!errors.length) return null;
  let next: SaveDraftInput = { ...payload };
  for (const e of errors) {
    const parts = e.path.split('.').filter(Boolean);
    if (parts[0] === 'draft') parts.shift();
    const head = parts[0];
    if (head === 'title' || head === 'slug') {
      const value = saved[head];
      if (value === undefined) return null;
      next = { ...next, [head]: value };
    } else if (head === 'settings') {
      if (!next.settings || !saved.settings) return null;
      const s = holdSettings(next.settings, saved.settings, parts.slice(1));
      if (!s) return null;
      next = { ...next, settings: s };
    } else {
      if (!next.draft || !saved.draft) return null;
      const d = holdDraft(next.draft, saved.draft, parts);
      if (!d) return null;
      next = { ...next, draft: d };
    }
  }
  return { payload: next, held: [...errors] };
}
