/**
 * MCP Tool Merge Tests (Node + workerd): add-on tools join the core table only on a usable private route
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import type { MergedAddons } from '@/registry';
import { coreMcpTools } from './mcp';

/** A merged set with one add-on and its tools. */
function merged(tools: Record<string, { route: string }>): MergedAddons {
  const mcpTools = Object.fromEntries(
    Object.entries(tools).map(([k, t]) => [k, { description: 'Does a thing.', route: t.route, input: z.object({}) }]),
  );
  return { active: [{ id: 'acme', version: '1.0.0', apiVersion: '^1', mcpTools }] } as unknown as MergedAddons;
}

describe('coreMcpTools', () => {
  it('adds add-on tools as <addonId>_<tool> on <addonId>/<route>', () => {
    const routes = { 'acme/ping': { permission: 'plugins:read', handler: () => null } } as never;
    const out = coreMcpTools(merged({ ping: { route: 'ping' } }), routes);
    expect(out.acme_ping).toMatchObject({ route: 'acme/ping' });
    expect(out.list_forms?.route).toBe('mcp/list_forms');
  });

  it('skips tools whose route is missing, public, raw or GET-only', () => {
    const routes = {
      'acme/pub': { public: true, handler: () => null },
      'acme/raw': { permission: 'plugins:read', response: 'raw', handler: () => null },
      'acme/get': { permission: 'plugins:read', methods: ['GET'], handler: () => null },
    } as never;
    const out = coreMcpTools(
      merged({ a: { route: 'missing' }, b: { route: 'pub' }, c: { route: 'raw' }, d: { route: 'get' } }),
      routes,
    );
    expect(Object.keys(out).filter((k) => k.startsWith('acme_'))).toEqual([]);
  });
});
