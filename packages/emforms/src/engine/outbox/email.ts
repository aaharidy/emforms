/**
 * Notification + Autoresponder Emails
 *
 * Text + escaped HTML. "Link only" rules never put answers in the email.
 */

/**
 * Internal Dependencies
 */
import type { EntryDoc, FormDoc, FormRevision } from '@emforms/schema';
import type { EngineConfig } from '@/engine/deps';
import type { MailMessage } from '@/engine/ports';
import { answerLines, escapeHtml, plainLabel, recall } from './text';

/** Loose email check for Reply-To. */
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,253}\.[^\s@.]{2,63}$/;

/** Removes line breaks from header-like text (no header injection). */
function oneLine(text: string, max = 200): string {
  return text
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Text + HTML body from paragraphs and answer lines. */
function body(
  paragraphs: string[],
  lines: Array<[string, string]>,
  link: string | null,
): { text: string; html: string } {
  const text = [...paragraphs, '', ...lines.map(([l, v]) => `${l}: ${v}`), ...(link ? ['', link] : [])].join('\n');
  const rows = lines
    .map(([l, v]) => `<tr><th align="left">${escapeHtml(l)}</th><td>${escapeHtml(v)}</td></tr>`)
    .join('');
  const html = [
    ...paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`),
    rows ? `<table cellpadding="4">${rows}</table>` : '',
    link ? `<p><a href="${escapeHtml(link)}">${escapeHtml(link)}</a></p>` : '',
  ].join('');
  return { text, html };
}

/** Builds the messages of notify rule `index` (one per recipient group). */
export function notificationMessages(
  index: number,
  form: FormDoc,
  revision: FormRevision,
  entryId: string,
  entry: EntryDoc,
  config: EngineConfig,
): MailMessage[] {
  const rule = form.settings.notify[index];
  if (!rule || rule.to.length === 0) return [];
  const def = revision.definition;
  const subject = oneLine(recall(rule.subject || `New entry: ${form.title}`, def, entry.answers)) || 'New entry';
  const link = `${config.adminUrl}?form=${encodeURIComponent(entry.formId)}&entry=${encodeURIComponent(entryId)}`;
  const intro = `New entry for "${plainLabel(form.title)}" on ${config.siteName}.`;
  const lines = rule.includeAnswers ? answerLines(def, entry.answers, entry.files) : [];
  const { text, html } = body([intro], lines, link);
  const reply = rule.replyToField ? entry.answers[rule.replyToField] : undefined;
  const replyTo = typeof reply === 'string' && EMAIL.test(reply) ? reply : undefined;
  return rule.to
    .filter((to) => EMAIL.test(to))
    .map((to) => ({ to, subject, text, html, ...(replyTo ? { replyTo } : {}) }));
}

/** Builds the autoresponder message, or null when it does not apply; `replyTo` is the site's reply-to setting. */
export function autoresponderMessage(
  form: FormDoc,
  revision: FormRevision,
  entry: EntryDoc,
  replyTo: string | null = null,
): MailMessage | null {
  const ar = form.settings.autoresponder;
  const to = ar ? entry.answers[ar.toField] : undefined;
  if (!ar || typeof to !== 'string' || !EMAIL.test(to)) return null;
  const def = revision.definition;
  const subject = oneLine(recall(ar.subject || form.title, def, entry.answers)) || form.title;
  const paragraphs = recall(ar.body, def, entry.answers)
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const { text, html } = body(paragraphs, [], null);
  return { to, subject, text, html, ...(replyTo && EMAIL.test(replyTo) ? { replyTo } : {}) };
}
