/**
 * Loopback-only servers: listen calls and host flags.
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { scanFile } from '../listen-hosts.mjs';

/** Builds code at runtime so this file holds no flagged call itself. */
const L = (args) => `server${'.'}listen(${args});`;
const ANY = ['0', '0', '0', '0'].join('.');

describe('scanFile', () => {
  it.each([
    [L('port'), /without an explicit/],
    [L('port, () => log()'), /without an explicit/],
    [L(`port, '${ANY}'`), /without an explicit/],
    [L('{ port: 3000 }'), /without a loopback host/],
    [`"dev": "astro dev --port 4500 ${'--'}host"`, /cli-bare-host/],
    [`"dev": "astro dev --host ${ANY}"`, /cli-any-host/],
    [`spawn('wrangler', ['dev', '--ip', '${ANY}'])`, /cli-any-host/],
    [`server: { port: 4500, ${'host'}: true }`, /config-any-host/],
    [`server: { host: '${ANY}' }`, /config-any-host/],
  ])('flags %s', (code, why) => {
    expect(
      scanFile(code)
        .map((p) => p.why)
        .join('\n'),
    ).toMatch(why);
  });

  it.each([
    L(`port, '127.0.0.1', () => log()`),
    L('PORT, HOST, () => ready()'),
    L(`{ port, host: '127.0.0.1' }`),
    `"dev": "astro dev --port 4500 --host 127.0.0.1"`,
    `"start": "wrangler dev --port 4510 --ip 127.0.0.1"`,
    `server: { port: 4500, host: '127.0.0.1' }`,
    `/** a ${'.'}listen(port) note in a comment */`,
    `const title = 'loopback-only listen and --host';`,
  ])('passes %s', (code) => {
    expect(scanFile(code)).toEqual([]);
  });

  it('reports the right line after a block comment', () => {
    expect(scanFile(`/**\n * x\n */\n${L('port')}`)[0]?.line).toBe(4);
  });
});
