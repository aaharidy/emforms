/**
 * defineIntegration Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { checkIntegration, defineIntegration } from './define-integration';
import type { IntegrationDef } from './types/integration';

/** A minimal valid module. */
function sample(over: Partial<IntegrationDef> = {}): IntegrationDef {
  return defineIntegration({
    id: 'acme/crm',
    label: 'Acme CRM',
    icon: 'plug',
    category: 'crm',
    auth: { type: 'apiKey', fields: { apiKey: { kind: 'secret', label: 'API key' } } },
    hosts: ['api.acme.example.test'],
    verify: async () => ({ ok: true, account: 'Acme' }),
    actions: {
      create_contact: { label: 'Create contact', triggers: ['entry.completed'], deliver: async () => ({ ok: true }) },
    },
    ...over,
  });
}

describe('defineIntegration', () => {
  it('returns the definition unchanged', () => {
    const def = sample();
    expect(defineIntegration(def)).toBe(def);
  });
});

describe('checkIntegration', () => {
  it('accepts a valid module', () => {
    expect(checkIntegration(sample())).toEqual([]);
  });

  it('refuses bad ids, timeouts, rate limits, call counts and signing sizes', () => {
    const bad = sample({
      id: 'NoVendor',
      timeoutMs: 20_000,
      rateLimit: { perMinute: 0 },
      auth: { type: 'url', field: { kind: 'secret', label: 'URL' }, signing: { label: 'S', prefix: 'x_', bytes: 8 } },
      actions: {
        'Bad-Id': { label: 'x', triggers: ['entry.completed'], calls: 0, deliver: async () => ({ ok: true }) },
      },
    });
    expect(checkIntegration(bad)).toHaveLength(6);
  });

  it('needs at least one action', () => {
    expect(checkIntegration(sample({ actions: {} }))).toContain('at least one action is needed');
  });
});
