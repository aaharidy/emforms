/**
 * Client Field Enhancers Registry
 *
 * Small enhancers per core field type (only where native HTML is not enough). Add-ons register theirs with
 * `window.emforms.field(type, enhancer)`.
 */

/**
 * Internal Dependencies
 */
import type { FieldEnhancer } from '../registry';

/** Live "n / max" counter under a textarea, shown from 80% of the limit. */
const longText: FieldEnhancer = (shell) => {
  const area = shell.querySelector<HTMLTextAreaElement>('textarea[data-emf-count]');
  const out = area ? shell.querySelector<HTMLElement>(`#${area.dataset.emfCount}`) : null;
  if (!area || !out) return;
  const template = out.textContent?.replace(/\d+/, '{n}') ?? '';
  /** Updates the counter text. */
  const update = (): void => {
    out.textContent = template.replace('{n}', String(area.value.length));
    out.hidden = area.maxLength > 0 && area.value.length < area.maxLength * 0.8;
  };
  area.addEventListener('input', update);
  update();
};

/** Adds `https://` to a web address typed without a scheme. */
const url: FieldEnhancer = (shell) => {
  const input = shell.querySelector<HTMLInputElement>('input[type=url]');
  input?.addEventListener('change', () => {
    const v = input.value.trim();
    if (v && !/^[a-z][a-z0-9+.-]*:/i.test(v) && /\.[a-z]{2,}/i.test(v)) input.value = `https://${v}`;
  });
};

/** Fills a `source: query` hidden field from the page URL. */
const hidden: FieldEnhancer = (input) => {
  const el = input as HTMLInputElement;
  const param = el.dataset.param;
  if (param && !el.value) el.value = new URLSearchParams(location.search).get(param)?.slice(0, 500) ?? '';
};

/** Shuffles options per visitor (`randomize`); "Other" stays last and keys follow the new order. */
const choice: FieldEnhancer = (shell) => {
  const list = shell.querySelector<HTMLElement>('.emf-options[data-randomize]');
  if (!list) return;
  const items = Array.from(list.children) as HTMLElement[];
  const other = items.find((i) => i.querySelector('input[value="_other"]'));
  const rest = items.filter((i) => i !== other);
  for (let i = rest.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j] as HTMLElement, rest[i] as HTMLElement];
  }
  [...rest, ...(other ? [other] : [])].forEach((item, i) => {
    list.append(item);
    const key = item.querySelector<HTMLElement>('.emf-key');
    if (key && i < 26) {
      key.textContent = String.fromCharCode(65 + i);
      item.dataset.key = key.textContent;
    }
  });
};

/** Core enhancers keyed by field type id. */
export const coreFieldEnhancers: Readonly<Record<string, FieldEnhancer>> = {
  'core/long_text': longText,
  'core/url': url,
  'core/hidden': hidden,
  'core/choice': choice,
};
