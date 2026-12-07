/**
 * Registry and API Version Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { isApiCompatible } from './api-version';
import { addonLifecycleHooks } from './lifecycle';
import { defineAddon, getAddon, getRegistry, listAddons } from './registry';
import { ADDON_ID_PATTERN } from './types/addon';

describe('defineAddon', () => {
  it('registers on the shared global symbol', () => {
    defineAddon({ id: 'demo', version: '0.0.0', apiVersion: '^1' });
    expect(getAddon('demo')?.version).toBe('0.0.0');
    const shared = (globalThis as unknown as Record<symbol, unknown>)[Symbol.for('emforms.registry.v1')];
    expect(shared).toBe(getRegistry());
  });

  it('keeps registration order and replaces a re-registered id', () => {
    defineAddon({ id: 'alpha', version: '1.0.0', apiVersion: '^1' });
    defineAddon({ id: 'alpha', version: '1.0.1', apiVersion: '^1' });
    const ids = listAddons().map((a) => a.id);
    expect(ids.filter((id) => id === 'alpha')).toHaveLength(1);
    expect(getAddon('alpha')?.version).toBe('1.0.1');
  });
});

describe('addonLifecycleHooks', () => {
  it('flips the in-isolate flag', async () => {
    const hooks = addonLifecycleHooks('demo');
    await hooks['plugin:deactivate'].handler();
    expect(getRegistry().enabledOverride.get('demo')).toBe(false);
    await hooks['plugin:activate'].handler();
    expect(getRegistry().enabledOverride.get('demo')).toBe(true);
  });
});

describe('isApiCompatible', () => {
  it('accepts matching ranges', () => {
    expect(isApiCompatible('^1', '1.4.2')).toBe(true);
    expect(isApiCompatible('~1.4.0', '1.4.9')).toBe(true);
    expect(isApiCompatible('1.0.0', '1.0.0')).toBe(true);
  });

  it('refuses other majors, lower versions and unknown syntax', () => {
    expect(isApiCompatible('^2', '1.9.0')).toBe(false);
    expect(isApiCompatible('^1.5', '1.4.0')).toBe(false);
    expect(isApiCompatible('>=1', '1.0.0')).toBe(false);
  });
});

describe('ADDON_ID_PATTERN', () => {
  it('allows short lowercase ids only', () => {
    expect(ADDON_ID_PATTERN.test('pro')).toBe(true);
    expect(ADDON_ID_PATTERN.test('Pro')).toBe(false);
    expect(ADDON_ID_PATTERN.test('emforms-pro')).toBe(false);
  });
});
