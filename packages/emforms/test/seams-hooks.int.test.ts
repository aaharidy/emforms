/**
 * Add-on Seams: hooks (apiVersion 1.1; Node, real EmDash runtime)
 *
 * `submit.rollback` + `SubmitState.idemKey`, async `render.form` with settings, `EventBatch.fieldIds`,
 * `entry.beforeDelete` on trash, `entry.afterRestore`, `settings.validate`, hooks run on a read-only licence.
 */

/**
 * External Dependencies
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { getRegistry } from '@emforms/sdk';
import { changeStatus } from '@/engine/entries';
import { resetAccumulator } from '@/engine/events';
import { saveFormDraft } from '@/engine/forms';
import { resetLimiter } from '@/engine/limits/memory';
import { bootSite, type TestSite } from './harness';
import { contactSettings, seedContact, tokenAged } from './fixtures';
import { registerSeamAddon, resetSeam, seam, seamAddon, unregisterSeamAddon } from './seam-addon';

let site: TestSite;
let formId: string;

beforeAll(async () => {
  registerSeamAddon();
  site = await bootSite();
  formId = await site.run((deps) => seedContact(deps));
});

afterAll(() => unregisterSeamAddon());

beforeEach(() => resetSeam());

afterEach(() => {
  resetLimiter();
  resetAccumulator();
});

/** Sends a JS submit; `answers` default to a valid contact. */
async function submit(idemKey: string, answers: Record<string, unknown> = {}, extra: Record<string, unknown> = {}) {
  const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
  const body = {
    token,
    idemKey,
    answers: { q_name: 'Ada Example', q_email: 'ada@example.test', ...answers },
    ...extra,
  };
  return site.call('submit', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    settle: true,
  });
}

describe('submit.rollback + idemKey', () => {
  it('does not roll back a stored entry and hands the idemKey to afterStore', async () => {
    const idem = crypto.randomUUID();
    expect((await submit(idem)).status).toBe(200);
    expect([seam.log.accepted, seam.log.rollbacks, seam.log.storedIdem]).toEqual([1, [], [idem]]);
  });

  it('rolls back once for a 422, a spam hit, a duplicate and a reject', async () => {
    expect((await submit(crypto.randomUUID(), { q_email: 'not-an-email' })).status).toBe(422);
    expect((await submit(crypto.randomUUID(), {}, { hp: 'bot' })).status).toBe(200);
    const idem = crypto.randomUUID();
    await submit(idem);
    await submit(idem);
    seam.reject = true;
    expect((await submit(crypto.randomUUID())).status).toBe(409);
    expect(seam.log.rollbacks).toEqual(['invalid', 'spam', 'duplicate', 'rejected']);
  });

  it('answers a reject with the ending it names, and an error for an unknown ending', async () => {
    const rev = await site.run((deps) => deps.repo.revisions.get(formId, 1));
    const ending = rev?.definition.endings[0]?.id as string;
    seam.reject = true;
    seam.rejectEnding = ending;
    const full = await submit(crypto.randomUUID());
    expect(full.status).toBe(409);
    expect(await full.json()).toEqual({ ok: false, code: 'FORM_FULL', errors: [], ending });
    seam.rejectEnding = 'e_missing';
    const plain = (await (await submit(crypto.randomUUID())).json()) as Record<string, unknown>;
    expect(plain).toMatchObject({ ok: false, code: 'FORM_FULL' });
    expect(plain.ending).toBeUndefined();
    expect(seam.log.rollbacks).toEqual(['rejected', 'rejected']);
  });

  it('runs the copy merged at boot when a second copy of the add-on registers later', async () => {
    let copyCalls = 0;
    /** The late copy's hook. */
    const counted = async () => {
      copyCalls += 1;
      return undefined;
    };
    const copy = { ...seamAddon, hooks: { 'submit.beforeAccept': counted } };
    getRegistry().addons.set(seamAddon.id, copy);
    try {
      await submit(crypto.randomUUID());
    } finally {
      getRegistry().addons.set(seamAddon.id, seamAddon);
    }
    expect([seam.log.accepted, copyCalls]).toEqual([1, 0]);
  });

  it('runs hooks on a read-only (lapsed) licence: the core gates only routes', async () => {
    seam.gate = 'read-only';
    await submit(crypto.randomUUID());
    expect(seam.log.accepted).toBe(1);
  });
});

describe('render.form (async, with settings)', () => {
  it('awaits the hook with c and private settings, never rendering them', async () => {
    const res = await site.call(`render?form=${formId}`);
    const { data } = (await res.json()) as { data: { html: string } };
    expect(data.html).toMatch(/data-seam-renders="\d+"/);
    expect(data.html).toContain('data-seam-notify="1"');
    expect(data.html).not.toContain('owner@example.test');
  });

  it('shows the built-in note on load when the hook vetoes (full, closed, not open)', async () => {
    const notes = { full: 'This form is full.', closed: 'This form is closed.', not_open: 'This form isn’t open yet.' };
    for (const [reason, note] of Object.entries(notes)) {
      seam.unavailable = reason as keyof typeof notes;
      const res = await site.call(`render?form=${formId}`);
      const { data } = (await res.json()) as { data: { html: string; needs: string[] } };
      expect(data.html).toContain('emf--closed');
      expect(data.html).toContain(note);
      expect(data.html).not.toContain('<form');
    }
  });

  it('prefers the hook ending over the veto, and renders the form without one', async () => {
    const rev = await site.run((deps) => deps.repo.revisions.get(formId, 1));
    seam.unavailable = 'full';
    seam.renderEnding = rev?.definition.endings[0]?.id ?? null;
    const ended = (await (await site.call(`render?form=${formId}`)).json()) as { data: { html: string } };
    expect(ended.data.html).toContain('emf--done');
    expect(ended.data.html).not.toContain('This form is full.');
    // the owner's ending for a full form gets the lock, not the success check (I3-23)
    expect(ended.data.html).toContain('data-reason="FORM_FULL"');
    seam.unavailable = 'not_open';
    const soon = (await (await site.call(`render?form=${formId}`)).json()) as { data: { html: string } };
    expect(soon.data.html).toContain('data-reason="FORM_NOT_OPEN"');
    seam.unavailable = null;
    const plain = (await (await site.call(`render?form=${formId}`)).json()) as { data: { html: string } };
    expect(plain.data.html).toContain('data-reason="FORM_CLOSED"');
    resetSeam();
    const ok = (await (await site.call(`render?form=${formId}&status=ok`)).json()) as { data: { html: string } };
    expect(ok.data.html).not.toContain('data-reason');
    resetSeam();
    const open = (await (await site.call(`render?form=${formId}`)).json()) as { data: { html: string } };
    expect(open.data.html).toContain('<form');
  });
});

describe('events.accept', () => {
  it('gets the published field ids of the form', async () => {
    const token = await site.run((deps) => tokenAged(deps, formId, 10_000));
    await site.call('events', {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: JSON.stringify({ token, events: [{ name: 'view', formId }] }),
    });
    expect(seam.log.fieldIds[0]?.[formId]).toEqual(['q_name', 'q_email', 'q_msg', 'q_topic', 'q_cv']);
  });
});

describe('entry status hooks', () => {
  it('calls beforeDelete for spam and trash (old status kept) and afterRestore on the way back', async () => {
    const entryId = await site.run(async (deps) => {
      const page = await deps.repo.entries.page({
        formId,
        status: 'new',
        from: '2000-01-01T00:00:00Z',
        to: '2100-01-01T00:00:00Z',
        limit: 1,
      });
      return page.items[0]?.id ?? '';
    });
    await site.run((deps) => changeStatus(deps, entryId, 'trash'));
    await site.run((deps) => changeStatus(deps, entryId, 'spam'));
    await site.run((deps) => changeStatus(deps, entryId, 'new'));
    expect(seam.log.deleted.map((r) => r.reason)).toEqual(['trash']);
    expect(seam.log.restored).toEqual([{ id: entryId, formId, reason: 'restore' }]);
  });
});

describe('settings.validate', () => {
  it('refuses a save with add-on issues and keeps a good one', async () => {
    const bad = { ...contactSettings(), ext: { seamtest: { limit: -1 } } };
    const refused = await site.run((deps) => saveFormDraft(deps, formId, { settings: bad }));
    expect(refused).toMatchObject({ ok: false, code: 'INVALID_SETTINGS' });
    expect((refused as { issues: Array<{ path: string }> }).issues[0]?.path).toBe('ext.seamtest.limit');
    const good = { ...contactSettings(), ext: { seamtest: { limit: 5 } } };
    expect(await site.run((deps) => saveFormDraft(deps, formId, { settings: good }))).toMatchObject({ ok: true });
  });
});
