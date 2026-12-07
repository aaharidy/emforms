/**
 * No-JS Ending Recall Integration Tests (Node, real runtime): after a no-JS send, the ending shows the visitor's
 * own answers through a signed, 10-minute `emf_r` ref, on a no-store page; a forged or foreign ref gets the fallback.
 */

/**
 * External Dependencies
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

/**
 * Internal Dependencies
 */
import { createForm, publishForm } from '@/engine/forms';
import { resetLimiter } from '@/engine/limits/memory';
import { contactDefinition, contactSettings, multipart, seedContact, tokenAged } from './fixtures';
import { bootSite, type TestSite } from './harness';

let site: TestSite;
let formId: string;
let otherId: string;

beforeAll(async () => {
  site = await bootSite();
  formId = await site.run(async (deps) => {
    const definition = contactDefinition();
    const first = definition.endings[0];
    if (first) first.title = 'Thanks, {{answer:q_name|friend}}!';
    const created = await createForm(deps, {
      title: 'Recall',
      slug: 'recall',
      definition,
      settings: contactSettings(),
    });
    if (!created.ok) throw new Error(created.code);
    await publishForm(deps, created.id);
    return created.id;
  });
  otherId = await site.run((deps) => seedContact(deps, 'other'));
});

afterEach(() => {
  resetLimiter();
  vi.useRealTimers();
});

/** Sends the recall form without JS (`ageMs` = fill time, `extra` = more parts); returns the 303 location. */
async function sendNoJs(name: string, ageMs = 10_000, extra: Array<[string, string]> = []): Promise<string> {
  const token = await site.run((deps) => tokenAged(deps, formId, ageMs));
  const { body, contentType } = multipart([
    ['_token', token],
    ['_back', '/f/recall'],
    ['q_name', name],
    ['q_email', 'nora@example.test'],
    ...extra,
  ]);
  const res = await site.call('submit', {
    method: 'POST',
    headers: { 'content-type': contentType },
    body,
    settle: true,
  });
  expect(res.status).toBe(303);
  return res.headers.get('location') ?? '';
}

/** Renders the ending page for a recall ref. */
async function ending(form: string, ref: string): Promise<{ html: string; noStore: boolean }> {
  const res = await site.call(`render?form=${form}&status=ok&recall=${encodeURIComponent(ref)}`);
  return ((await res.json()) as { data: { html: string; noStore: boolean } }).data;
}

describe('no-JS ending recall (B5)', () => {
  it('shows the visitor name on the ending, on a page that is never cached', async () => {
    const location = await sendNoJs('Nora Test');
    expect(location).toMatch(/^\/f\/recall\?emf=ok&emf_r=ent_[0-9A-Z]{26}\.[\w-]{22}#emf-/);
    const ref = decodeURIComponent(location.split('emf_r=')[1]?.split('#')[0] ?? '');
    const page = await ending('recall', ref);
    expect(page.html).toContain('Thanks, Nora Test!');
    expect(page.noStore).toBe(true);
  });

  // The real site (Playwright, autofill) sends in about a second: the silent spam path must look the same.
  it('recalls the name after a too-fast or honeypot send, stored as spam under the signed entry id', async () => {
    for (const [name, age, extra] of [
      ['Fast Test', 300, []],
      ['Trap Test', 10_000, [['_hp', 'x']]],
    ] as const) {
      const location = await sendNoJs(name, age, [...extra]);
      const ref = decodeURIComponent(location.split('emf_r=')[1]?.split('#')[0] ?? '');
      expect((await ending('recall', ref)).html).toContain(`Thanks, ${name}!`);
      const entry = await site.run((deps) => deps.repo.entries.get(ref.split('.')[0] ?? ''));
      expect(entry?.status).toBe('spam');
    }
  });

  it('falls back for a forged ref, a ref of another form, and after 10 minutes', async () => {
    const location = await sendNoJs('Nora Test');
    const ref = decodeURIComponent(location.split('emf_r=')[1]?.split('#')[0] ?? '');
    expect((await ending('recall', `${ref.slice(0, -2)}xx`)).html).toContain('Thanks, friend!');
    expect((await ending('other', ref)).html).not.toContain('Nora Test');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 11 * 60_000);
    const late = await ending('recall', ref);
    expect(late.html).toContain('Thanks, friend!');
    expect(late.noStore).toBe(false);
  });

  it('adds no ref when the ending has no recall token', async () => {
    const token = await site.run((deps) => tokenAged(deps, otherId, 10_000));
    const { body, contentType } = multipart([
      ['_token', token],
      ['_back', '/f/other'],
      ['q_name', 'Omar Test'],
      ['q_email', 'omar@example.test'],
    ]);
    const res = await site.call('submit', {
      method: 'POST',
      headers: { 'content-type': contentType },
      body,
      settle: true,
    });
    expect(res.headers.get('location')).toBe(`/f/other?emf=ok#emf-${otherId}`);
  });
});
