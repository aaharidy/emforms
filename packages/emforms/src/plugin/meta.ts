/**
 * Plugin Identity
 *
 * The id is the storage key and route prefix: it can never change after launch.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { PortableTextBlockConfig } from 'emdash';

/**
 * Internal Dependencies
 */
import { version } from '../../package.json';

/** Permanent plugin id. */
export const PLUGIN_ID = 'emforms';

/** Plugin version, read from package.json at build time, so a release never shows a stale number (V3-23). */
export const PLUGIN_VERSION: string = version;

/** Portable Text block type owned by emforms (the official plugin owns `emdash-form`). */
export const BLOCK_TYPE = 'emforms-form';

/** Route that fills the block's form picker (`{ items: [{ id, name }] }`). */
export const BLOCK_OPTIONS_ROUTE = 'forms/options';

/** The PT block: a Block Kit select whose options come from `forms/options` (stored as `node.form`). */
export const PORTABLE_TEXT_BLOCK: PortableTextBlockConfig = {
  type: BLOCK_TYPE,
  label: 'Form',
  icon: 'code',
  category: 'Embeds',
  description: 'Show one of your forms',
  fields: [{ type: 'select', action_id: 'form', label: 'Form', options: [], optionsRoute: BLOCK_OPTIONS_ROUTE }],
};

/** Admin pages in the sidebar; all join the "Forms" folder (EmDash folds one group across plugins). */
export const ADMIN_PAGES = [
  { path: '/', label: 'Forms', icon: 'list', group: 'Forms' },
  { path: '/entries', label: 'Entries', icon: 'tray', group: 'Forms' },
  { path: '/analytics', label: 'Analytics', icon: 'chart-bar', group: 'Forms' },
  { path: '/integrations', label: 'Integrations', icon: 'plug', group: 'Forms' },
  { path: '/settings', label: 'Settings', icon: 'gear', group: 'Forms' },
];

/** Dashboard widgets. */
export const ADMIN_WIDGETS: Array<{ id: string; title: string; size: 'half' }> = [
  { id: 'recent-entries', title: 'Recent entries', size: 'half' },
  { id: 'forms-health', title: 'Forms health', size: 'half' },
];
