/**
 * MCP Tools (Node, real EmDash runtime and its plugin MCP dispatch)
 *
 * Registration, drafts only from create/update, publish needs an admin, private settings stay private.
 */

/**
 * External Dependencies
 */
import { beforeAll, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { createField, type FormDefinition } from '@emforms/schema';
import { privateCall } from './admin-call';
import { contactDefinition, seedContact } from './fixtures';
import { bootSite, type TestSite } from './harness';
import { callTool } from './mcp-call';

let site: TestSite;
let contactId: string;

beforeAll(async () => {
  site = await bootSite();
  contactId = await site.run((deps) => seedContact(deps, 'contact'));
});

describe('registration', () => {
  it('registers every tool on a private route with the right permission', async () => {
    const tools = await (
      site.runtime as unknown as {
        getPluginMcpTools(id: string): Promise<Array<{ name: string; permission: string; destructive: boolean }>>;
      }
    ).getPluginMcpTools('emforms');
    const by = Object.fromEntries(tools.map((t) => [t.name, t]));
    expect(by.list_forms?.permission).toBe('plugins:read');
    expect(by.create_form?.permission).toBe('plugins:read');
    expect(by.publish_form).toMatchObject({ permission: 'plugins:manage', destructive: true });
    expect(by.delete_entries).toMatchObject({ permission: 'plugins:manage', destructive: true });
    const consent = (
      site.runtime as unknown as { serializePluginMcpConsent(t: unknown, id: string): string }
    ).serializePluginMcpConsent(tools, 'emforms');
    expect(JSON.parse(consent)).toHaveLength(9);
  });
});

describe('forms tools', () => {
  it('creates a draft from a definition and never publishes it', async () => {
    const res = await callTool<{ id: string; status: string; slug: string; publishedRev: number | null }>(
      site,
      'create_form',
      { title: 'Feedback form', definition: contactDefinition() },
      'editor',
    );
    expect(res.ok && res.data).toMatchObject({ status: 'draft', slug: 'feedback-form', publishedRev: null });
    const again = await callTool<{ slug: string }>(site, 'create_form', { title: 'Feedback form' }, 'editor');
    expect(again.ok && again.data.slug).toBe('feedback-form-2');
  });

  it('answers path-based issues with a fix for a bad definition', async () => {
    const def = contactDefinition() as FormDefinition;
    def.fields.push(createField('core/short_text', 'q_name', 'Duplicate'));
    const res = await callTool(site, 'create_form', { title: 'Broken', definition: def }, 'editor');
    expect(res.ok).toBe(false);
    if (res.ok) return;
    expect(res.code).toBe('VALIDATION_FAILED');
    expect(res.message).toMatch(/`definition\.fields\[5\]\.id`/);
  });

  it('updates the draft only; the live revision stays until an admin publishes', async () => {
    const created = await callTool<{ id: string }>(site, 'create_form', { title: 'Survey' }, 'editor');
    if (!created.ok) throw new Error(created.code);
    const id = created.data.id;
    const def = contactDefinition();
    const up = await callTool<{ fields: number; status: string }>(
      site,
      'update_form_draft',
      { formId: id, definition: def },
      'editor',
    );
    expect(up.ok && up.data).toMatchObject({ fields: 5, status: 'draft' });
    expect(await callTool(site, 'publish_form', { formId: id }, 'editor')).toMatchObject({
      ok: false,
      code: 'INSUFFICIENT_PERMISSIONS',
    });
    const pub = await callTool<{ status: string; publishedRev: number; path: string }>(
      site,
      'publish_form',
      { formId: id },
      'admin',
    );
    expect(pub.ok && pub.data).toMatchObject({ status: 'published', publishedRev: 1, path: '/f/survey' });
    await callTool(site, 'update_form_draft', { formId: id, title: 'Survey v2' }, 'editor');
    const got = await callTool<{ title: string; publishedRev: number }>(site, 'get_form', { formId: id }, 'editor');
    expect(got.ok && got.data).toMatchObject({ title: 'Survey v2', publishedRev: 1 });
  });

  it('lists forms with paging and hides private settings in get_form', async () => {
    const page = await callTool<{ items: unknown[]; cursor: string | null; hasMore: boolean }>(
      site,
      'list_forms',
      { limit: 2 },
      'editor',
    );
    expect(page.ok && page.data.items).toHaveLength(2);
    expect(page.ok && page.data.hasMore).toBe(true);
    const next = await callTool<{ items: unknown[] }>(
      site,
      'list_forms',
      { limit: 2, cursor: page.ok ? page.data.cursor : '' },
      'editor',
    );
    expect(next.ok && next.data.items.length).toBeGreaterThan(0);
    const got = await callTool(site, 'get_form', { formId: contactId }, 'editor');
    expect(JSON.stringify(got)).not.toContain('owner@example.test');
    expect(got.ok && got.data).toMatchObject({ settings: { notifications: [{ recipients: 1 }], autoresponder: true } });
  });

  it('the routes check the role too (an editor calling mcp/publish_form directly)', async () => {
    const res = await privateCall(site, 'mcp/publish_form', { formId: contactId }, 'editor');
    expect(res.status).toBe(403);
  });

  it('refuses unknown forms, authors and extra keys', async () => {
    expect(await callTool(site, 'get_form', { formId: 'frm_01JD00000000000000000000ZZ' })).toMatchObject({
      ok: false,
      code: 'FORM_NOT_FOUND',
    });
    expect(await callTool(site, 'list_forms', {}, 'author')).toMatchObject({
      ok: false,
      code: 'INSUFFICIENT_PERMISSIONS',
    });
    expect(await callTool(site, 'create_form', { title: 'X', status: 'published' }, 'editor')).toMatchObject({
      ok: false,
      code: 'INVALID_PARAMS',
    });
  });
});
