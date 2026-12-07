/**
 * Test Add-on for the apiVersion 1.1 Seams
 *
 * Registers `seamtest` (routes, hooks, gate, templates, themes) and records what the core hands it. Test-only.
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { createEmptyDefinition } from '@emforms/schema';
import {
  AddonError,
  type AddonDefinition,
  type EntryRef,
  type GateResult,
  getRegistry,
  type RollbackReason,
  type UnavailableReason,
} from '@emforms/sdk';

/** Add-on id. */
export const SEAM_ADDON_ID = 'seamtest';

/** What the hooks saw. */
export interface SeamLog {
  /** `submit.beforeAccept` calls. */
  accepted: number;
  /** `submit.rollback` reasons. */
  rollbacks: RollbackReason[];
  /** `idemKey` seen in `submit.afterStore`. */
  storedIdem: Array<string | null>;
  /** `entry.beforeDelete` refs. */
  deleted: EntryRef[];
  /** `entry.afterRestore` refs. */
  restored: EntryRef[];
  /** `fieldIds` of `events.accept` batches. */
  fieldIds: Array<Record<string, readonly string[]>>;
}

/** Shared mutable state of the test add-on. */
export const seam = {
  log: { accepted: 0, rollbacks: [], storedIdem: [], deleted: [], restored: [], fieldIds: [] } as SeamLog,
  /** Gate answer for `seam_feature`. */
  gate: 'on' as GateResult,
  /** `submit.beforeAccept` rejects when true. */
  reject: false,
  /** Ending the reject names (`Reject.ending`). */
  rejectEnding: undefined as string | undefined,
  /** `render.form` sets this veto (apiVersion 1.4). */
  unavailable: null as UnavailableReason | null,
  /** `render.form` sets this ending override. */
  renderEnding: null as string | null,
};

/** Clears the log between tests. */
export function resetSeam(): void {
  seam.log = { accepted: 0, rollbacks: [], storedIdem: [], deleted: [], restored: [], fieldIds: [] };
  seam.gate = 'on';
  seam.reject = false;
  seam.rejectEnding = undefined;
  seam.unavailable = null;
  seam.renderEnding = null;
}

/** JSON body of the token route. */
const tokenBody = z.object({ token: z.string(), secret: z.string().optional() });

/** The add-on definition. */
export const seamAddon: AddonDefinition = {
  id: SEAM_ADDON_ID,
  version: '0.0.1',
  apiVersion: '^1.1',
  routes: {
    peek: {
      public: true,
      token: 'required',
      request: { body: 'json', maxBytes: 4096 },
      input: tokenBody,
      /** Returns what the core gave: token, site, core data, secret round trip. */
      async handler(c) {
        const token = c.token;
        if (!token) throw new AddonError('NO_TOKEN', 'missing', 500);
        const form = await c.core.forms.get(token.formId);
        const revision = await c.core.revisions.get(token.formId, token.rev);
        const window = await c.core.entries.window({
          formId: token.formId,
          status: 'new',
          from: '2000-01-01T00:00:00.000Z',
          to: '2100-01-01T00:00:00.000Z',
          limit: 100,
        });
        const counters = await c.core.counters.getMany(token.formId, ['20000101']);
        const input = c.input as z.infer<typeof tokenBody>;
        if (input.secret) await c.secrets.set('apiKey', input.secret);
        return {
          token,
          origin: c.site.origin,
          title: form?.title ?? null,
          fields: revision?.definition.fields.length ?? 0,
          windowCreated: window.items.map((i) => i.data.createdAt),
          counterDays: counters.size,
          secret: await c.secrets.get('apiKey'),
          forms: (await c.core.forms.list()).length,
        };
      },
    },
    fail: {
      public: true,
      request: { body: 'json', maxBytes: 1024 },
      /** Throws a typed add-on error. */
      async handler() {
        throw new AddonError('SEAM_FULL', 'This is full.', 409, { left: 0 });
      },
    },
    write: {
      public: true,
      feature: 'seam_feature',
      writes: true,
      request: { body: 'json', maxBytes: 1024 },
      /** A gated write. */
      async handler() {
        return { wrote: true };
      },
    },
  },
  hooks: {
    /** Counts, and rejects when asked. */
    async 'submit.beforeAccept'() {
      seam.log.accepted += 1;
      if (!seam.reject) return undefined;
      return { code: 'FORM_FULL', message: 'Full.', ...(seam.rejectEnding ? { ending: seam.rejectEnding } : {}) };
    },
    /** Records the reason. */
    async 'submit.rollback'(_state, reason) {
      seam.log.rollbacks.push(reason);
    },
    /** Records the idemKey. */
    async 'submit.afterStore'(state) {
      seam.log.storedIdem.push(state.idemKey);
    },
    /** Async render hook: reads add-on KV and the private settings. */
    async 'render.form'(state, c) {
      const seen = ((await c.kv.get<number>('renders')) ?? 0) + 1;
      await c.kv.set('renders', seen);
      state.attributes['seam-renders'] = String(seen);
      state.attributes['seam-notify'] = String(state.settings.notify.length);
      if (seam.unavailable) state.unavailable = seam.unavailable;
      if (seam.renderEnding) state.endingOverride = seam.renderEnding;
    },
    /** Records field ids. */
    async 'events.accept'(batch) {
      seam.log.fieldIds.push(batch.fieldIds);
    },
    /** Records refs. */
    async 'entry.beforeDelete'(ref) {
      seam.log.deleted.push(ref);
    },
    /** Records refs. */
    async 'entry.afterRestore'(ref) {
      seam.log.restored.push(ref);
    },
    /** `ext.seamtest.limit` must be a positive integer. */
    async 'settings.validate'(input) {
      const limit = (input.ext as { limit?: unknown } | undefined)?.limit;
      if (limit === undefined || (Number.isInteger(limit) && Number(limit) > 0)) return undefined;
      return [{ path: 'limit', code: 'INVALID', message: 'Use a whole number above 0.' }];
    },
  },
  templates: [
    {
      id: 'seamtest/legacy',
      label: 'Legacy',
      description: 'A 1.0 template',
      category: 'event',
      definition: createEmptyDefinition(),
    },
    {
      id: 'seamtest/premium',
      title: 'Premium',
      description: 'Gated',
      category: 'survey',
      suggested: { title: 'Premium', slug: 'premium' },
      definition: createEmptyDefinition(),
      settings: {
        notify: [],
        integrations: [],
        spam: { turnstile: false, honeypot: true, minFillMs: 0 },
        retentionDays: null,
      },
      feature: 'seam_feature',
    },
  ],
  /** Answers `seam.gate` for `seam_feature`. */
  async gate(feature) {
    return feature === 'seam_feature' ? seam.gate : 'off';
  },
};

/** Registers the add-on (call before `bootSite`). */
export function registerSeamAddon(): void {
  getRegistry().addons.set(SEAM_ADDON_ID, seamAddon);
}

/** Removes it again (keeps other files at zero add-ons). */
export function unregisterSeamAddon(): void {
  getRegistry().addons.delete(SEAM_ADDON_ID);
}
