/**
 * Inbox Sources (integration, Node: real EmDash runtime)
 *
 * A test add-on adds its own rows to the inbox: merged newest first into the bounded windows, paged with one
 * cursor, gated, never in counts or CSV, opened in the drawer through `entries/source-get`.
 */

/**
 * External Dependencies
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { defineAddon, type GateResult, type InboxSourceRow } from '@emforms/sdk';
import type { EntryCounts, EntryListResponse, ExportPage, SourceEntryDetail } from '@/routes/admin/types';
import { privateCall } from '../admin-call';
import { seedContact, tokenAged } from '../fixtures';
import { bootSite, type TestSite } from '../harness';

/** Test source state: rows in memory, gate, failure switch, calls. */
const src = { rows: [] as InboxSourceRow[], gate: 'on' as GateResult, fail: false, calls: 0 };

defineAddon({
  id: 'tst',
  version: '0.0.1',
  apiVersion: '^1.1',
  inboxSources: {
    rows: {
      label: 'Draft',
      idPrefix: 'tst_',
      feature: 'tst_rows',
      /** Rows with `at` in [from, to), newest first. */
      async list(_c, q) {
        src.calls += 1;
        if (src.fail) throw new Error('boom');
        const hits = src.rows.filter((r) => r.at >= q.from && r.at < q.to).sort((a, b) => b.at.localeCompare(a.at));
        return { items: hits.slice(0, q.limit), hasMore: hits.length > q.limit };
      },
      /** One row. */
      async get(_c, id) {
        const r = src.rows.find((x) => x.id === id);
        return r ? { ...r, formId, formRev: 1 } : null;
      },
    },
  },
  gate: async (feature) => (feature === 'tst_rows' ? src.gate : 'off'),
});

let site: TestSite;
let formId = '';

/** A source row `seconds` from now (the window starts 5 minutes before the form was created). */
function row(n: number, seconds: number): InboxSourceRow {
  return {
    id: `tst_${String(n).padStart(26, '0')}`,
    at: new Date(Date.now() + seconds * 1000).toISOString(),
    answers: { q_name: `Draft ${n}` },
    ext: { kind: 'draft', answered: 1 },
  };
}

/** Lists one inbox page as admin. */
async function list(extra: Record<string, unknown> = {}): Promise<EntryListResponse> {
  return (await privateCall<EntryListResponse>(site, 'entries/list', { formId, folder: 'inbox', limit: 50, ...extra }))
    .data;
}

/** Walks every page with `limit`; returns the ids in order. */
async function walk(limit: number): Promise<string[]> {
  const ids: string[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < 40; i += 1) {
    const page = await list({ limit, ...(cursor ? { cursor } : {}) });
    ids.push(...page.items.map((r) => r.id));
    if (!page.hasMore || !page.cursor) break;
    cursor = page.cursor;
  }
  return ids;
}

beforeAll(async () => {
  site = await bootSite();
  formId = await site.run((deps) => seedContact(deps));
  for (const [n, name] of ['Lena Example', 'Omar Example', 'Rae Example'].entries()) {
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
    const res = await site.call('submit', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        token,
        idemKey: `idem-src-${n}-0123456789`,
        answers: { q_name: name, q_email: `p${n}@example.test`, q_topic: 'help', q_msg: 'Hi' },
      }),
      settle: true,
    });
    expect(res.status).toBe(200);
  }
});

beforeEach(() => {
  src.rows = [row(1, 60), row(2, -120)];
  src.gate = 'on';
  src.fail = false;
  src.calls = 0;
});

describe('entries/list with an inbox source', () => {
  it('merges source rows newest first with their badge, add-on ext and no star', async () => {
    const page = await list();
    expect(page.items.map((r) => r.answers.q_name)).toEqual([
      'Draft 1',
      'Rae Example',
      'Omar Example',
      'Lena Example',
      'Draft 2',
    ]);
    expect(page.items[0]).toMatchObject({
      id: row(1, 0).id,
      source: { id: 'tst/rows', label: 'Draft' },
      status: 'read',
      starred: false,
      ext: { tst: { kind: 'draft', answered: 1 } },
    });
    expect(page.items[1]?.source).toBeUndefined();
  });

  it('pages entries and source rows with one cursor, without gaps or repeats', async () => {
    src.rows = Array.from({ length: 60 }, (_, i) => row(i + 10, -1 - 3 * i));
    for (const limit of [2, 25, 50]) {
      const ids = await walk(limit);
      expect(ids).toHaveLength(63);
      expect(new Set(ids).size).toBe(63);
    }
  });

  it('keeps tab counts and the CSV export entry-only', async () => {
    const counts = await privateCall<EntryCounts>(site, 'entries/counts', {
      formId,
      from: '2000-01-01T00:00:00.000Z',
      to: '2999-01-01T00:00:00.000Z',
    });
    expect(counts.data).toMatchObject({ inbox: 3, unread: 3 });
    const csv = await privateCall<ExportPage>(site, 'entries/export-page', { formId, folder: 'inbox', limit: 100 });
    expect(csv.data.rows.map((r) => r.id).every((id) => id.startsWith('ent_'))).toBe(true);
    expect(csv.data.rows).toHaveLength(3);
    expect(src.calls).toBe(0);
  });

  it('shows no source rows when the gate is off, and the inbox still loads when the source throws', async () => {
    src.gate = 'off';
    expect((await list()).items.some((r) => r.source)).toBe(false);
    src.gate = 'on';
    src.fail = true;
    const page = await list();
    expect(page.items.map((r) => r.answers.q_name)).toEqual(['Rae Example', 'Omar Example', 'Lena Example']);
  });

  it('adds nothing to the Spam folder (sources default to the inbox)', async () => {
    const spam = await list({ folder: 'spam' });
    expect(spam.items).toHaveLength(0);
    expect(src.calls).toBe(0);
  });

  it('uses at most one extra query a page for a source', async () => {
    src.rows = [];
    const before = site.queries.count;
    await list();
    const withSource = site.queries.count - before;
    src.gate = 'off';
    const before2 = site.queries.count;
    await list();
    expect(withSource).toBeLessThanOrEqual(site.queries.count - before2 + 1);
  });
});

describe('entries/source-get', () => {
  it('loads one source row with the questions of its revision', async () => {
    const res = await privateCall<SourceEntryDetail>(site, 'entries/source-get', { id: row(1, 0).id });
    expect(res.data).toMatchObject({ id: row(1, 0).id, formId, source: { id: 'tst/rows', label: 'Draft' } });
    expect(res.data.answers).toEqual({ q_name: 'Draft 1' });
    expect(res.data.definition.fields.length).toBeGreaterThan(0);
  });

  it('answers 404 for a gone or gated row and 400 for an entry id', async () => {
    expect((await privateCall(site, 'entries/source-get', { id: `tst_${'9'.repeat(26)}` })).status).toBe(404);
    src.gate = 'off';
    expect((await privateCall(site, 'entries/source-get', { id: row(1, 0).id })).status).toBe(404);
    expect((await privateCall(site, 'entries/source-get', { id: `ent_${'A'.repeat(26)}` })).status).toBe(400);
  });
});
