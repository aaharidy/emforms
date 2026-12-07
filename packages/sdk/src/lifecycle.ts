/**
 * Add-on Plugin Lifecycle Hooks
 *
 * EmDash runs these on the add-on's own plugin when an admin toggles it; they flip the in-isolate flag.
 */

/**
 * Internal Dependencies
 */
import { getRegistry } from './registry';

/** A minimal EmDash hook entry. */
interface LifecycleHook {
  /** Hook handler. */
  handler: () => Promise<void>;
}

/** Returns `plugin:activate` / `plugin:deactivate` hooks for an add-on plugin's `definePlugin({ hooks })`. */
export function addonLifecycleHooks(addonId: string): Record<'plugin:activate' | 'plugin:deactivate', LifecycleHook> {
  return {
    'plugin:activate': {
      /** Marks the add-on on in this isolate; never throws. */
      handler: async () => {
        getRegistry().enabledOverride.set(addonId, true);
      },
    },
    'plugin:deactivate': {
      /** Marks the add-on off in this isolate; never throws. */
      handler: async () => {
        getRegistry().enabledOverride.set(addonId, false);
      },
    },
  };
}
