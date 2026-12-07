/**
 * Admin Catalog Gating (integration, Node: real EmDash runtime on SQLite)
 *
 * `forms/catalog` flags, `forms/create` refusing unappliable templates, `forms/save-draft` theme changes.
 */

/**
 * External Dependencies
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { createEmptyDefinition, defaultFormSettings } from '@emforms/schema';
import { type AddonDefinition, type GateResult, getRegistry } from '@emforms/sdk';
import { CORE_THEMES } from '@/builtins/themes';
import type { CatalogResponse, FormDetail, SaveResult } from '@/routes/admin/types';
import { bootSite, type TestSite } from '../harness';
import { callAdmin } from './admin-routes.fixture';

/** Test add-on id. */
const ID = 'cattest';

/** Gate answer the test add-on gives for its feature. */
const state = { gate: 'on' as GateResult };

/** A test add-on with one gated template and one gated theme. */
const addon: AddonDefinition = {
  id: ID,
  version: '0.0.1',
  apiVersion: '^1.1',
  templates: [
    {
      id: 'cattest/premium',
      title: 'Premium survey',
      description: 'A gated template.',
      category: 'survey',
      suggested: { title: 'Premium survey', slug: 'premium-survey' },
      definition: createEmptyDefinition(),
      settings: defaultFormSettings(),
      feature: 'cat_feature',
    },
  ],
  themes: [
    {
      id: 'cattest/ocean',
      label: 'Ocean',
      tokens: { ...(CORE_THEMES[0]?.tokens ?? {}) } as never,
      feature: 'cat_feature',
    },
  ],
  /** Answers `state.gate` for its feature. */
  async gate(feature) {
    return feature === 'cat_feature' ? state.gate : 'off';
  },
};

let site: TestSite;

beforeAll(async () => {
  getRegistry().addons.set(ID, addon);
  site = await bootSite();
});

afterAll(() => {
  getRegistry().addons.delete(ID);
  getRegistry().enabledOverride.delete(ID);
});

beforeEach(() => {
  state.gate = 'on';
  getRegistry().enabledOverride.delete(ID);
});

/** Reads the catalog and returns the add-on template and theme. */
async function addonItems() {
  const cat = await callAdmin<CatalogResponse>(site, 'forms/catalog', {});
  return {
    cat,
    tpl: cat.templates.find((t) => t.id === 'cattest/premium'),
    theme: cat.themes.find((t) => t.id === 'cattest/ocean'),
  };
}

describe('forms/catalog', () => {
  it('lists core items as usable and the add-on items as usable when the gate is on', async () => {
    const { cat, tpl, theme } = await addonItems();
    const core = cat.templates.find((t) => t.id === 'core/contact');
    expect(core).toMatchObject({ source: 'core', available: true, gate: 'on', canApply: true, label: 'Contact form' });
    expect(cat.themes.filter((t) => t.source === 'core')).toHaveLength(CORE_THEMES.length);
    expect(tpl).toMatchObject({ source: ID, available: true, gate: 'on', canApply: true, label: 'Premium survey' });
    expect(theme).toMatchObject({ source: ID, sourceLabel: 'Cattest', available: true, gate: 'on', canApply: true });
    expect(cat.themes.find((t) => t.source === 'core')).not.toHaveProperty('sourceLabel');
  });

  it('marks add-on items unavailable when the gate says off', async () => {
    state.gate = 'off';
    const { tpl, theme } = await addonItems();
    expect(tpl).toMatchObject({ available: false, gate: 'off', canApply: false });
    expect(theme).toMatchObject({ available: false, gate: 'off', canApply: false });
  });

  it('keeps read-only items listed as available but not appliable', async () => {
    state.gate = 'read-only';
    const { tpl, theme } = await addonItems();
    expect(tpl).toMatchObject({ available: true, gate: 'read-only', canApply: false });
    expect(theme).toMatchObject({ available: true, gate: 'read-only', canApply: false });
  });

  it('marks add-on items unavailable when the add-on is turned off', async () => {
    getRegistry().enabledOverride.set(ID, false);
    const { tpl } = await addonItems();
    expect(tpl).toMatchObject({ available: false, gate: 'off', canApply: false });
  });
});

describe('forms/create with add-on templates', () => {
  it('refuses a read-only or off template with TEMPLATE_UNAVAILABLE', async () => {
    for (const gate of ['read-only', 'off'] as const) {
      state.gate = gate;
      const err = await callAdmin(site, 'forms/create', { title: 'Gated', template: 'cattest/premium' }).catch(
        (e: unknown) => e,
      );
      expect(err).toMatchObject({ code: 'TEMPLATE_UNAVAILABLE', status: 403, details: { gate, source: ID } });
      expect((err as Error).message).toContain('licence');
    }
  });

  it('creates from an add-on template when the gate is on, and from a core template always', async () => {
    const a = await callAdmin<{ id: string }>(site, 'forms/create', { title: 'Premium', template: 'cattest/premium' });
    state.gate = 'off';
    const b = await callAdmin<{ id: string }>(site, 'forms/create', { title: 'Core', template: 'core/contact' });
    expect([a.id, b.id].every((id) => id.startsWith('frm_'))).toBe(true);
  });
});

describe('forms/save-draft theme changes', () => {
  /** Creates a core form and returns its id, revision and draft. */
  async function coreForm(title: string) {
    const { id, revision } = await callAdmin<{ id: string; revision: string }>(site, 'forms/create', {
      title,
      template: 'core/contact',
    });
    const detail = await callAdmin<FormDetail>(site, 'forms/get', { id });
    return { id, revision, draft: detail.doc.draft };
  }

  it('refuses a switch to a read-only add-on theme with THEME_UNAVAILABLE', async () => {
    const { id, revision, draft } = await coreForm('Theme refused');
    state.gate = 'read-only';
    const next = { ...draft, display: { ...draft.display, theme: { id: 'cattest/ocean' } } };
    await expect(callAdmin(site, 'forms/save-draft', { id, revision, draft: next })).rejects.toMatchObject({
      code: 'THEME_UNAVAILABLE',
      status: 403,
    });
  });

  it('keeps an already-set add-on theme after the licence lapses, and allows a switch back to core', async () => {
    const { id, revision, draft } = await coreForm('Theme kept');
    const ocean = { ...draft, display: { ...draft.display, theme: { id: 'cattest/ocean' } } };
    const first = await callAdmin<SaveResult>(site, 'forms/save-draft', { id, revision, draft: ocean });
    state.gate = 'off';
    const edited = {
      ...ocean,
      display: { ...ocean.display, theme: { id: 'cattest/ocean', tokens: { radius: '2px' } } },
    };
    const second = await callAdmin<SaveResult>(site, 'forms/save-draft', {
      id,
      revision: first.revision,
      draft: edited,
    });
    const back = { ...ocean, display: { ...ocean.display, theme: { id: CORE_THEMES[0]?.id ?? '' } } };
    await callAdmin<SaveResult>(site, 'forms/save-draft', { id, revision: second.revision, draft: back });
    const detail = await callAdmin<FormDetail>(site, 'forms/get', { id });
    expect(detail.doc.draft.display.theme.id).toBe(CORE_THEMES[0]?.id);
  });
});
