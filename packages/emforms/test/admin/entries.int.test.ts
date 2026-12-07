/**
 * Admin Entries, Reports, Settings and Dashboard Routes (integration, Node: real EmDash runtime on SQLite)
 *
 * Entries arrive through the real public `submit` route (JS path), then the admin lists, counts and moves them.
 */

/**
 * External Dependencies
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { resetLimiter } from '@/engine/limits/memory';
import type {
  DashboardSummary,
  EntryCounts,
  EntryListResponse,
  ExportPage,
  MeResponse,
  SettingsResponse,
} from '@/routes/admin/types';
import { seedContact, tokenAged } from '../fixtures';
import { bootSite, type TestSite } from '../harness';
import { callAdmin } from './admin-routes.fixture';
import { readWindowed } from '@/routes/admin/entries/service/window';
import { createAdminRepository } from '@/routes/admin/shared/repo';
import { SETTINGS_KEY } from '@/routes/admin/shared/settings';

let site: TestSite;
let formId: string;
const RANGE = { from: '2000-01-01T00:00:00.000Z', to: '2999-01-01T00:00:00.000Z' };

/** Submits one entry through the public JS submit route. */
async function submit(name: string, n: number): Promise<void> {
  const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
  const res = await site.call('submit', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      token,
      idemKey: `idem-admin-${n}-0123456789`,
      answers: { q_name: name, q_email: `p${n}@example.test`, q_topic: 'help', q_msg: 'Hello' },
    }),
    settle: true,
  });
  expect(res.status).toBe(200);
}

beforeAll(async () => {
  site = await bootSite();
  formId = await site.run((deps) => seedContact(deps));
  await submit('Lena Example', 1);
  await submit('Omar Example', 2);
});

afterEach(() => resetLimiter());

describe('entries/list + entries/counts', () => {
  it('lists the inbox newest first inside bounded windows and counts from daily counters', async () => {
    const page = await callAdmin<EntryListResponse>(site, 'entries/list', { formId, folder: 'inbox', limit: 50 });
    expect(page.items.map((i) => i.answers.q_name)).toEqual(['Omar Example', 'Lena Example']);
    expect(await callAdmin<EntryCounts>(site, 'entries/counts', { formId, ...RANGE })).toMatchObject({
      inbox: 2,
      unread: 2,
      spam: 0,
    });
  });

  it('widens the window step by step and never reads an unbounded range', async () => {
    const page = await site.run((deps, ctx) =>
      readWindowed(createAdminRepository(deps.repo, ctx), {
        formId,
        statuses: ['new', 'read'],
        lower: '2020-01-01T00:00:00.000Z',
        upper: new Date(Date.now() + 60_000).toISOString(),
        limit: 1,
      }),
    );
    expect(page.items).toHaveLength(1);
    expect(page).toMatchObject({ hasMore: true });
    expect(page.queries).toBeGreaterThan(0);
  });
});

describe('entries/update, get, export, delete', () => {
  it('marks spam and back through the engine; tab counters follow; Not spam can send the notifications', async () => {
    const [first] = (await callAdmin<EntryListResponse>(site, 'entries/list', { formId, folder: 'inbox', limit: 50 }))
      .items;
    const id = first?.id ?? '';
    await callAdmin(site, 'entries/update', { ids: [id], action: 'spam' });
    expect(await callAdmin<EntryCounts>(site, 'entries/counts', { formId, ...RANGE })).toMatchObject({
      inbox: 1,
      spam: 1,
    });
    const spam = await callAdmin<EntryListResponse>(site, 'entries/list', { formId, folder: 'spam', limit: 10 });
    expect(spam.items[0]).toMatchObject({ id, spamReason: 'manual' });
    const mailsBefore = site.mails.length;
    await callAdmin(site, 'entries/update', { ids: [id], action: 'not_spam', notify: true });
    expect(await callAdmin<EntryCounts>(site, 'entries/counts', { formId, ...RANGE })).toMatchObject({
      inbox: 2,
      spam: 0,
    });
    expect(site.mails.length).toBeGreaterThan(mailsBefore);
  });

  it('opens an entry, marks it read, and exports full answers for an admin only', async () => {
    const [row] = (await callAdmin<EntryListResponse>(site, 'entries/list', { formId, folder: 'inbox', limit: 50 }))
      .items;
    const detail = await callAdmin<{ entry: { status: string }; definition: { fields: unknown[] } }>(
      site,
      'entries/get',
      { id: row?.id, markRead: true },
    );
    expect(detail.entry.status).toBe('read');
    const exp = await callAdmin<ExportPage>(site, 'entries/export-page', { formId, folder: 'inbox', limit: 100 });
    expect(exp.rows.length).toBe(2);
    await expect(
      callAdmin(site, 'entries/export-page', { formId, folder: 'inbox', limit: 100 }, 40),
    ).rejects.toMatchObject({ code: 'FORBIDDEN_ROLE' });
  });

  it('trashes and deletes for good (counters drop too)', async () => {
    const [row] = (await callAdmin<EntryListResponse>(site, 'entries/list', { formId, folder: 'inbox', limit: 50 }))
      .items;
    await callAdmin(site, 'entries/update', { ids: [row?.id], action: 'trash' });
    expect(await callAdmin<EntryCounts>(site, 'entries/counts', { formId, ...RANGE })).toMatchObject({ trash: 1 });
    expect(await callAdmin(site, 'entries/empty', { formId, folder: 'trash' })).toMatchObject({ removed: 1 });
    expect(await callAdmin<EntryCounts>(site, 'entries/counts', { formId, ...RANGE })).toMatchObject({
      inbox: 1,
      trash: 0,
    });
  });
});

describe('reports/summary + dashboard/summary', () => {
  it('fills every day of the range from the counters', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const out = await callAdmin<{ days: unknown[]; totals: { completes: number } }>(site, 'reports/summary', {
      formId,
      from: today,
      to: today,
    });
    expect(out.days).toHaveLength(1);
    expect(out.totals.completes).toBeGreaterThan(0);
    await expect(
      callAdmin(site, 'reports/summary', { formId, from: '2026-11-15', to: '2026-11-01' }),
    ).rejects.toMatchObject({ status: 422 });
  });

  it('hides recent names from roles that may not see entries', async () => {
    await site.run(async (_d, ctx) => ctx.kv.set(SETTINGS_KEY, { general: { entriesRole: 'admin' } }));
    const me = await callAdmin<MeResponse>(site, 'admin/me', {}, 40);
    expect(me.caps.viewEntries).toBe(false);
    const dash = await callAdmin<DashboardSummary>(site, 'dashboard/summary', {}, 40);
    expect(dash.recent).toEqual([]);
    expect((await callAdmin<DashboardSummary>(site, 'dashboard/summary', {}, 50)).recent.length).toBeGreaterThan(0);
    await site.run(async (_d, ctx) => ctx.kv.set(SETTINGS_KEY, {}));
  });
});

describe('settings/get + settings/save', () => {
  it('writes engine keys to ctx.settings and keeps the secret write-only', async () => {
    const base = (await callAdmin<SettingsResponse>(site, 'settings/get', {})).settings;
    const next = { ...base, spam: { ...base.spam, spamPerDay: 77 } };
    await callAdmin(site, 'settings/save', { settings: next });
    // The test site has no EMDASH_ENCRYPTION_KEY, so a secret is refused with a clear code (never stored in clear).
    await expect(
      callAdmin(site, 'settings/save', { settings: next, turnstileSecret: '0x4AAAAAAA-secret-1234' }),
    ).rejects.toMatchObject({ code: 'ENCRYPTION_KEY_MISSING', status: 409 });
    expect(await site.run(async (_d, ctx) => ctx.settings.get('spamPerDay'))).toBe(77);
    const again = await callAdmin<SettingsResponse>(site, 'settings/get', {});
    expect(again.settings.spam.spamPerDay).toBe(77);
    expect(JSON.stringify(again)).not.toContain('secret-1234');
    await expect(callAdmin(site, 'settings/get', {}, 40)).rejects.toMatchObject({ code: 'FORBIDDEN_ROLE' });
  });

  it('hands the reply-to address to the engine (autoresponder) and clears it', async () => {
    const base = (await callAdmin<SettingsResponse>(site, 'settings/get', {})).settings;
    await callAdmin(site, 'settings/save', { settings: { ...base, email: { replyTo: 'team@example.test' } } });
    expect(await site.run(async (deps) => deps.config.replyTo)).toBe('team@example.test');
    expect((await callAdmin<SettingsResponse>(site, 'settings/get', {})).settings.email.replyTo).toBe(
      'team@example.test',
    );
    await callAdmin(site, 'settings/save', { settings: { ...base, email: { replyTo: '' } } });
    expect(await site.run(async (deps) => deps.config.replyTo)).toBeNull();
  });
});
