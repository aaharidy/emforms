/**
 * MCP Entry Tools (Node, real EmDash runtime and its plugin MCP dispatch)
 *
 * Entries in bounded windows with personal data hidden by default, counters only in reports, delete is admin-only,
 * nothing personal in logs.
 */

/**
 * External Dependencies
 */
import { beforeAll, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { ADMIN_SETTINGS_KEY, MASKED } from '@/mcp';
import { seedContact, tokenAged } from './fixtures';
import { bootSite, type TestSite } from './harness';
import { callTool } from './mcp-call';

let site: TestSite;
let contactId: string;

/** Window that holds every test entry. */
const WINDOW = { from: '2026-01-01T00:00:00Z', to: '2026-03-01T00:00:00Z' };

/** Submits one contact entry. */
async function submit(name: string, email: string): Promise<void> {
  const token = await site.run((deps) => tokenAged(deps, contactId, 10_000));
  const res = await site.call('submit', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      token,
      idemKey: crypto.randomUUID(),
      answers: { q_name: name, q_email: email, q_msg: 'Hi' },
    }),
    settle: true,
  });
  if (res.status !== 200) throw new Error(`submit ${res.status}`);
}

beforeAll(async () => {
  site = await bootSite();
  contactId = await site.run((deps) => seedContact(deps, 'contact'));
  await submit('Mia Example', 'mia@example.test');
  await submit('Noa Example', 'noa@example.test');
});

/** Entries window around now (the fixtures submit with the real clock). */
function nowWindow() {
  const now = Date.now();
  return {
    from: `${new Date(now - 86_400_000).toISOString().slice(0, 19)}Z`,
    to: `${new Date(now + 60_000).toISOString().slice(0, 19)}Z`,
  };
}

describe('entries tools', () => {
  it('lists entries in a window with personal data hidden by default', async () => {
    const res = await callTool<{
      items: Array<{ answers: Array<{ fieldId: string; value: string; masked: boolean }> }>;
      piiShown: boolean;
    }>(site, 'list_entries', { formId: contactId, ...nowWindow() }, 'editor');
    expect(res.ok && res.data.items).toHaveLength(2);
    const answers = res.ok ? (res.data.items[0]?.answers ?? []) : [];
    expect(answers.find((a) => a.fieldId === 'q_email')).toMatchObject({ value: MASKED, masked: true });
    expect(answers.find((a) => a.fieldId === 'q_msg')).toMatchObject({ value: 'Hi', masked: false });
    expect(JSON.stringify(res)).not.toContain('@example.test');
  });

  it('shows personal data when asked and allowed; the entries role setting can forbid editors', async () => {
    const shown = await callTool<{ items: Array<{ id: string }>; piiShown: boolean }>(
      site,
      'list_entries',
      { formId: contactId, ...nowWindow(), includePii: true },
      'editor',
    );
    expect(shown.ok && shown.data.piiShown).toBe(true);
    expect(JSON.stringify(shown)).toContain('@example.test');
    await site.run(async (_d, ctx) => ctx.kv.set(ADMIN_SETTINGS_KEY, { general: { entriesRole: 'admin' } }));
    const id = shown.ok ? (shown.data.items[0]?.id ?? '') : '';
    // Same rule as the inbox: no entry data at all, not just masked personal data.
    const editor = await callTool(site, 'get_entry', { entryId: id, includePii: true }, 'editor');
    expect(editor).toMatchObject({ ok: false, code: 'FORBIDDEN_ROLE' });
    const listed = await callTool(site, 'list_entries', { formId: contactId, ...nowWindow() }, 'editor');
    expect(listed).toMatchObject({ ok: false, code: 'FORBIDDEN_ROLE' });
    const admin = await callTool<{ piiShown: boolean }>(site, 'get_entry', { entryId: id, includePii: true }, 'admin');
    expect(admin.ok && admin.data.piiShown).toBe(true);
    await site.run(async (_d, ctx) => ctx.kv.delete(ADMIN_SETTINGS_KEY));
  });

  it('refuses unbounded or inverted windows with a fix', async () => {
    const wide = await callTool(site, 'list_entries', {
      formId: contactId,
      from: '2025-01-01T00:00:00Z',
      to: '2026-01-01T00:00:00Z',
    });
    expect(wide).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(!wide.ok && wide.message).toMatch(/Split it/);
    expect(await callTool(site, 'list_entries', { formId: contactId, from: WINDOW.to, to: WINDOW.from })).toMatchObject(
      {
        ok: false,
        code: 'INVALID_INPUT',
      },
    );
  });

  it('reports counters only', async () => {
    const res = await callTool<Record<string, unknown>>(site, 'get_form_report', { formId: contactId }, 'editor');
    expect(res.ok && res.data).toMatchObject({ formId: contactId, completes: 2, inbox: { new: 2 } });
    expect(JSON.stringify(res)).not.toContain('Example');
    expect(
      await callTool(site, 'get_form_report', { formId: contactId, from: '2024-01-01', to: '2026-01-01' }),
    ).toMatchObject({
      ok: false,
      code: 'INVALID_INPUT',
    });
  });

  it('deletes entries for admins only', async () => {
    const list = await callTool<{ items: Array<{ id: string }> }>(site, 'list_entries', {
      formId: contactId,
      ...nowWindow(),
    });
    const ids = list.ok ? list.data.items.map((i) => i.id) : [];
    expect(await callTool(site, 'delete_entries', { ids }, 'editor')).toMatchObject({
      ok: false,
      code: 'INSUFFICIENT_PERMISSIONS',
    });
    expect(await callTool(site, 'delete_entries', { ids }, 'admin')).toMatchObject({ ok: true, data: { deleted: 2 } });
    expect(await callTool(site, 'get_entry', { entryId: ids[0] })).toMatchObject({
      ok: false,
      code: 'ENTRY_NOT_FOUND',
    });
  });

  it('writes no answers or emails to the log', () => {
    const log = site.logs.join('\n');
    expect(log).not.toContain('@example.test');
    expect(log).not.toContain('Mia Example');
  });
});
