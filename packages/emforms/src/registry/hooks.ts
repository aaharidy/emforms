/**
 * Add-on Hook Runner
 *
 * Runs the hooks of every active add-on in plugin order through `runAddon`. Hooks get only the on/off check: the core
 * cannot know which licensed feature a hook serves, so an add-on gates itself inside (a lapsed licence may still need
 * `submit.beforeAccept`). A hook that throws a domain or add-on error rejects the call; any other error is logged
 * and skipped, except `submit.beforeAccept`, which fails closed.
 */

/**
 * Internal Dependencies
 */
import {
  type AddonContext,
  type AddonDefinition,
  type AddonHookName,
  type FieldErrors,
  isAddonError,
  type Reject,
  type SettingsIssue,
} from '@emforms/sdk';
import type { AddonHookRunner, AddonSettingsIssue } from '@/engine/deps';
import { DomainError } from '@/engine/errors';
import type { RouteCtx } from './context';
import { runAddon } from './run';

/** True for errors a hook may throw on purpose (they reach the caller). */
function isExpected(error: unknown): boolean {
  return error instanceof DomainError || isAddonError(error);
}

/** Builds the runner for this request. */
export function createHookRunner(addons: AddonDefinition[], ctx: RouteCtx): AddonHookRunner {
  /** Runs one hook on every add-on that has it; `onError` gives the value of a hook that failed unexpectedly. */
  async function each<R>(
    name: AddonHookName,
    call: (def: AddonDefinition, c: AddonContext) => Promise<R>,
    onError: (def: AddonDefinition, error: unknown) => R | undefined,
    rethrow = true,
  ): Promise<R[]> {
    const out: R[] = [];
    for (const def of addons) {
      if (!def.hooks?.[name]) continue;
      try {
        const run = await runAddon(def, undefined, false, ctx, (c) => call(def, c));
        if (run.ran && run.value !== undefined) out.push(run.value);
      } catch (error) {
        if (rethrow && isExpected(error)) throw error;
        ctx.log.warn('add-on hook failed', { addonId: def.id, code: name });
        const fallback = onError(def, error);
        if (fallback !== undefined) out.push(fallback);
      }
    }
    return out;
  }

  /** Runs a hook that returns nothing; unexpected errors are logged. */
  const fire = (name: AddonHookName, call: (def: AddonDefinition, c: AddonContext) => Promise<unknown>) =>
    each(
      name,
      async (def, c) => void (await call(def, c)),
      () => undefined,
    ).then(() => undefined);

  return {
    /** First reject wins; a throwing hook fails closed. */
    async beforeAccept(state) {
      const rejects = await each<Reject | undefined>(
        'submit.beforeAccept',
        (def, c) => def.hooks?.['submit.beforeAccept']?.(state, c) ?? Promise.resolve(undefined),
        () => ({ code: 'ADDON_FAILED', message: 'This form cannot take answers right now.' }),
      );
      return rejects.find((r): r is Reject => Boolean(r)) ?? null;
    },
    /** Merges field errors. */
    async validate(state) {
      const all = await each<FieldErrors | undefined>(
        'submit.validate',
        (def, c) => def.hooks?.['submit.validate']?.(state, c) ?? Promise.resolve(undefined),
        () => undefined,
      );
      return Object.assign({}, ...all.filter(Boolean)) as FieldErrors;
    },
    /** Runs after the insert (never for spam). */
    afterStore: (state) => fire('submit.afterStore', async (def, c) => def.hooks?.['submit.afterStore']?.(state, c)),
    /** Gives back `beforeAccept` work; never throws (the submit already has its answer). */
    async rollback(state, reason) {
      await each(
        'submit.rollback',
        async (def, c) => void (await def.hooks?.['submit.rollback']?.(state, reason, c)),
        () => undefined,
        false,
      );
    },
    /** Awaits each hook (sync 1.0 hooks and async 1.1 hooks). */
    renderForm: (state) => fire('render.form', async (def, c) => def.hooks?.['render.form']?.(state, c)),
    /** Adds counter deltas. */
    eventsAccept: (batch) => fire('events.accept', async (def, c) => def.hooks?.['events.accept']?.(batch, c)),
    /** Undo add-on aggregates before delete, spam or trash. */
    beforeDelete: (ref) => fire('entry.beforeDelete', async (def, c) => def.hooks?.['entry.beforeDelete']?.(ref, c)),
    /** Add an entry back after a restore. */
    afterRestore: (ref) => fire('entry.afterRestore', async (def, c) => def.hooks?.['entry.afterRestore']?.(ref, c)),
    /** Collects issues for `settings.ext.<addonId>`; paths are prefixed with `ext.<addonId>.`. */
    async validateSettings(input) {
      const lists = await each<AddonSettingsIssue[]>(
        'settings.validate',
        async (def, c) => {
          const ext = input.settings.ext?.[def.id];
          const issues = await def.hooks?.['settings.validate']?.({ ...input, ext }, c);
          return (issues ?? []).map((i: SettingsIssue) => ({
            addonId: def.id,
            path: i.path ? `ext.${def.id}.${i.path}` : `ext.${def.id}`,
            code: i.code,
            message: i.message,
          }));
        },
        () => undefined,
      );
      return lists.flat();
    },
  };
}
