/**
 * Lifecycle Integration Tests: outbox retries, entry actions, retention, KV sweeps, privacy (Node, real runtime)
 */

/**
 * External Dependencies
 */
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { DOC_ID_PREFIX, type EntryDoc } from '@emforms/schema';
import { countersFor } from '@/engine/counters';
import { changeStatus, deleteEntries, sendNotificationsFor } from '@/engine/entries';
import { retryDueJobs } from '@/engine/outbox';
import { eraseSubject, exportSubject, findSubjectEntries } from '@/engine/privacy';
import { runRetention } from '@/engine/retention';
import { sweepShortLived } from '@/engine/sweep';
import { DAY_MS, dayKey, iso } from '@/engine/time';
import { newEntryId, newUploadId } from '@/security';
import { bootSite, type TestSite } from './harness';
import { contactSettings, seedContact } from './fixtures';

let site: TestSite;
let formId: string;

/** A stored entry `ageDays` old. */
function entry(status: EntryDoc['status'], ageDays: number, email = 'pat@example.test'): EntryDoc {
  const at = Date.now() - ageDays * DAY_MS;
  return {
    schemaVersion: 1,
    formId,
    formRev: 1,
    status,
    spamReason: status === 'spam' ? 'honeypot' : null,
    starred: false,
    createdAt: iso(at),
    expiresAt: null,
    subjectHash: null,
    answers: { q_name: 'Pat Example', q_email: email },
    files: [],
    meta: {},
    consents: [],
    ext: {},
  };
}

/** Whole-range window. */
const ALL = { from: '2000-01-01T00:00:00Z', to: '2100-01-01T00:00:00Z' };

beforeAll(async () => {
  site = await bootSite({ files: { driver: 'local', dir: mkdtempSync(join(tmpdir(), 'emforms-')) } });
  const settings = contactSettings();
  settings.retentionDays = 30;
  formId = await site.run((deps) => seedContact(deps, 'life', settings));
});

describe('outbox', () => {
  it('retries a failed email from cron with backoff, then marks it done', async () => {
    const id = newEntryId(Date.now());
    const result = await site.run(async (deps) => {
      await deps.repo.entries.insertOnce(id, entry('new', 0));
      const job = {
        entryId: id,
        formId,
        state: 'pending' as const,
        runAt: iso(Date.now() - 1000),
        createdAt: iso(Date.now()),
        targets: [{ kind: 'email' as const, id: 'notify_0', attempt: 1, state: 'pending' as const, deferrals: 0 }],
      };
      await deps.repo.outbox.put(`${DOC_ID_PREFIX.job}${id}`, job);
      return retryDueJobs(deps);
    });
    expect(result.done).toBeGreaterThanOrEqual(1);
    expect(site.mails.some((m) => m.to === 'owner@example.test')).toBe(true);
  });

  it('marks a target failed when there is no email provider', async () => {
    const id = newEntryId(Date.now());
    const job = await site.run(async (deps) => {
      await deps.repo.entries.insertOnce(id, entry('new', 0));
      const noMail = { ...deps, mailer: { available: false, send: async () => undefined } };
      await deps.repo.outbox.put(`${DOC_ID_PREFIX.job}${id}`, {
        entryId: id,
        formId,
        state: 'pending',
        runAt: iso(Date.now() - 1000),
        createdAt: iso(Date.now()),
        targets: [{ kind: 'email', id: 'notify_0', attempt: 0, state: 'pending', deferrals: 0 }],
      });
      await retryDueJobs(noMail);
      return deps.repo.outbox.get(`${DOC_ID_PREFIX.job}${id}`);
    });
    expect(job?.targets[0]?.state).toBe('failed');
    expect(job?.targets[0]?.lastError?.code).toBe('NO_EMAIL_PROVIDER');
  });
});

describe('entry actions', () => {
  it('moves tab counters on status changes and restores spam with notifications', async () => {
    const id = newEntryId(Date.now());
    const day = dayKey(Date.now());
    const out = await site.run(async (deps) => {
      await deps.repo.entries.insertOnce(id, entry('spam', 0));
      await deps.repo.counters.increment(formId, day, { spam: 1 });
      const before = await countersFor(deps.repo.counters, formId, day, day);
      const change = await changeStatus(deps, id, 'new');
      const sent = await sendNotificationsFor(deps, id);
      const after = await countersFor(deps.repo.counters, formId, day, day);
      return { before, change, sent, after };
    });
    expect(out.change).toMatchObject({ ok: true, from: 'spam', to: 'new' });
    expect(out.sent).toBe(true);
    expect(out.after.tabs.spam).toBe(out.before.tabs.spam - 1);
    expect(out.after.tabs.new).toBe(out.before.tabs.new + 1);
  });

  it('deletes an entry with its files and outbox doc', async () => {
    const id = newEntryId(Date.now());
    const gone = await site.run(async (deps) => {
      const doc = entry('new', 0);
      const key = `emforms/${formId}/${dayKey(Date.now())}/${newUploadId(Date.now())}`;
      await deps.files?.put(key, new Uint8Array([1, 2, 3]), 'application/pdf');
      doc.files = [
        { fieldId: 'q_cv', key, filename: 'a.pdf', contentType: 'application/pdf', size: 3, sha256: '0'.repeat(64) },
      ];
      await deps.repo.entries.insertOnce(id, doc);
      await deps.repo.outbox.put(`${DOC_ID_PREFIX.job}${id}`, {
        entryId: id,
        formId,
        state: 'done',
        runAt: iso(Date.now()),
        createdAt: iso(Date.now()),
        targets: [],
      });
      await deleteEntries(deps, [id]);
      return {
        entry: await deps.repo.entries.get(id),
        job: await deps.repo.outbox.get(`${DOC_ID_PREFIX.job}${id}`),
        file: await deps.files?.get(key),
      };
    });
    expect(gone).toEqual({ entry: null, job: null, file: null });
  });

  it('reports NOT_FOUND for a missing entry', async () => {
    expect(await site.run((deps) => changeStatus(deps, 'ent_missing', 'read'))).toEqual({
      ok: false,
      code: 'NOT_FOUND',
    });
  });
});

describe('retention', () => {
  it('purges old spam and entries past the form retention, keeps fresh ones', async () => {
    const ids = {
      oldSpam: newEntryId(Date.now() - 40 * DAY_MS),
      oldNew: newEntryId(Date.now() - 40 * DAY_MS),
      fresh: newEntryId(Date.now()),
    };
    const left = await site.run(async (deps) => {
      await deps.repo.entries.insertOnce(ids.oldSpam, entry('spam', 40));
      await deps.repo.entries.insertOnce(ids.oldNew, entry('new', 40));
      await deps.repo.entries.insertOnce(ids.fresh, entry('new', 1));
      // A fresh form doc starts its watermark at the form's createdAt; backdate it for the test.
      const f = await deps.repo.forms.getVersioned(formId);
      if (f) await deps.repo.forms.save(formId, { ...f.doc, createdAt: iso(Date.now() - 60 * DAY_MS) }, f.revision);
      const run = await runRetention(deps);
      return { run, found: [...(await deps.repo.entries.getMany([ids.oldSpam, ids.oldNew, ids.fresh])).keys()] };
    });
    expect(left.run.deleted).toBeGreaterThanOrEqual(2);
    expect(left.found).toEqual([ids.fresh]);
  });

  it('keeps an old entry moved to spam or trash today for the full grace period', async () => {
    const ids = { trash: newEntryId(Date.now() - 40 * DAY_MS), spam: newEntryId(Date.now() - 40 * DAY_MS) };
    const out = await site.run(async (deps) => {
      const keepId = await seedContact(deps, 'keep-forever', { ...contactSettings(), retentionDays: null });
      const f = await deps.repo.forms.getVersioned(keepId);
      if (f) await deps.repo.forms.save(keepId, { ...f.doc, createdAt: iso(Date.now() - 60 * DAY_MS) }, f.revision);
      await deps.repo.entries.insertOnce(ids.trash, { ...entry('read', 40), formId: keepId });
      await deps.repo.entries.insertOnce(ids.spam, { ...entry('read', 40), formId: keepId });
      await changeStatus(deps, ids.trash, 'trash');
      await changeStatus(deps, ids.spam, 'spam');
      await runRetention(deps);
      const left = await deps.repo.entries.getMany([ids.trash, ids.spam]);
      const restored = await changeStatus(deps, ids.trash, 'read');
      return { left: [...left.keys()].sort(), restored, after: (await deps.repo.entries.get(ids.trash))?.expiresAt };
    });
    expect(out.left).toEqual([ids.trash, ids.spam].sort());
    expect(out.restored.ok).toBe(true);
    expect(out.after).toBeNull();
  });
});

describe('KV sweeps', () => {
  it('lists only expired buckets and deletes unclaimed upload files', async () => {
    const old = Date.now() - 3 * DAY_MS;
    const uploadId = newUploadId(old);
    const key = `emforms/${formId}/${dayKey(old)}/${uploadId}`;
    const out = await site.run(async (deps) => {
      await deps.files?.put(key, new Uint8Array([1]), 'application/pdf');
      await deps.repo.shortLived.putUpload(uploadId, {
        formId,
        fieldId: 'q_cv',
        key,
        size: 1,
        createdAt: iso(old),
        claimedBy: null,
        expiresAt: iso(old + DAY_MS),
      });
      await deps.repo.shortLived.setState('sweep:upl', dayKey(old - DAY_MS));
      const fresh = newUploadId(Date.now());
      await deps.repo.shortLived.putUpload(fresh, {
        formId,
        fieldId: 'q_cv',
        key: 'k',
        size: 1,
        createdAt: iso(Date.now()),
        claimedBy: null,
        expiresAt: iso(Date.now() + DAY_MS),
      });
      const run = await sweepShortLived(deps);
      return {
        run,
        old: await deps.repo.shortLived.getUpload(uploadId),
        fresh: await deps.repo.shortLived.getUpload(fresh),
        file: await deps.files?.get(key),
      };
    });
    expect(out.run.files).toBeGreaterThanOrEqual(1);
    expect(out.old).toBeNull();
    expect(out.file).toBeNull();
    expect(out.fresh).not.toBeNull();
  });
});

describe('privacy', () => {
  it('finds, exports and erases one person', async () => {
    const out = await site.run(async (deps) => {
      const { subjectHashOf } = await import('@/engine/submit/entry');
      const id = newEntryId(Date.now());
      const doc = entry('read', 0, 'gdpr@example.test');
      doc.subjectHash = await subjectHashOf(deps, 'GDPR@example.test');
      await deps.repo.entries.insertOnce(id, doc);
      const found = await findSubjectEntries(deps, { formId, email: 'gdpr@example.test', ...ALL });
      const rows = await exportSubject(deps, found);
      const erased = await eraseSubject(deps, found);
      return { count: found.items.length, rows, erased };
    });
    expect(out.count).toBe(1);
    expect(out.rows[0]?.answers).toContainEqual(['Email', 'gdpr@example.test']);
    expect(out.erased).toBe(1);
  });
});

describe('cron dispatch', () => {
  it('runs every core task without throwing', async () => {
    for (const name of ['core_tick', 'outbox_retry', 'retention', 'upload_sweep', 'unknown_task'])
      await site.cron(name);
    expect(site.logs.join('\n')).not.toContain('cron task failed');
  });
});
