/**
 * Message Formatting
 *
 * `{name}` placeholders only; shared by the renderer and the client.
 */

/** Fills `{name}` placeholders; unknown names stay as they are. */
export function formatMessage(template: string, params: Readonly<Record<string, string | number>> = {}): string {
  return template.replace(/\{(\w+)\}/g, (all, name: string) => (name in params ? String(params[name]) : all));
}

/** Visitor size label in binary units with the plain "MB" / "KB" names (8 MiB shows "8 MB", a safe understatement). */
export function formatBytes(bytes: number): string {
  if (bytes >= 1_048_576) return `${Math.round((bytes / 1_048_576) * 10) / 10} MB`;
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
}

/** Message params from field settings (`{min}`, `{max}`, `{step}`, `{size}`). */
export function settingsParams(settings: object): Record<string, string | number> {
  const s = settings as Record<string, unknown>;
  const out: Record<string, string | number> = {};
  const pairs = [
    ['min', 'min'],
    ['max', 'max'],
    ['step', 'step'],
    ['minLength', 'min'],
    ['maxLength', 'max'],
    ['minSelected', 'min'],
    ['maxSelected', 'max'],
    ['maxFiles', 'max'],
  ] as const;
  for (const [from, to] of pairs) {
    const v = s[from];
    if (typeof v === 'number' || typeof v === 'string') out[to] = v;
  }
  if (typeof s.maxBytes === 'number') out.size = formatBytes(s.maxBytes);
  return out;
}
