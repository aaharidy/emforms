/**
 * Fake Network for Integration Tests
 *
 * Replaces `globalThis.fetch` so EmDash's real `ctx.http` (host check + SSRF guard with DNS over HTTPS) runs without
 * network: DoH answers for `*.example.test` come from a table, requests go to in-memory receivers. Nothing leaves.
 */

/** A receiver for one host. */
export type Receiver = (req: Request) => Response | Promise<Response>;

/** One request a receiver got. */
export interface SeenRequest {
  /** URL. */
  url: string;
  /** Method. */
  method: string;
  /** Lower-case headers. */
  headers: Record<string, string>;
  /** Body text. */
  body: string;
}

/** The installed fake. */
export interface FakeNet {
  /** Receivers by host (mutable per test). */
  receivers: Map<string, Receiver>;
  /** IP each host resolves to (default: a public documentation-free address). */
  dns: Map<string, string>;
  /** Requests that reached a receiver. */
  seen: SeenRequest[];
  /** DoH lookups made. */
  lookups: number;
  /** Puts the real fetch back. */
  restore(): void;
}

/** A made-up `EMDASH_ENCRYPTION_KEY` for tests (32 bytes, tests only). */
export const TEST_SITE_KEY = `emdash_enc_v1_${btoa('emforms-test-key-0123456789abcde').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')}`;

/** DoH endpoint EmDash uses. */
const DOH = 'https://cloudflare-dns.com/dns-query';

/** A public IPv4 the SSRF guard accepts (never contacted: the fake answers). */
export const PUBLIC_IP = '93.184.215.14';

/** Installs the fake; call before booting the site. */
export function installFakeNet(): FakeNet {
  const real = globalThis.fetch;
  const net: FakeNet = {
    receivers: new Map(),
    dns: new Map(),
    seen: [],
    lookups: 0,
    restore: () => {
      globalThis.fetch = real;
    },
  };
  /** Answers DoH and receiver requests. */
  const fake = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const req = new Request(input, init);
    const url = new URL(req.url);
    if (req.url.startsWith(DOH)) {
      net.lookups += 1;
      const name = url.searchParams.get('name') ?? '';
      const type = url.searchParams.get('type');
      const ip = net.dns.get(name) ?? (net.receivers.has(name) ? PUBLIC_IP : null);
      const answer = ip && type === 'A' ? [{ type: 1, data: ip }] : [];
      return Response.json({ Status: ip ? 0 : 3, Answer: answer });
    }
    const receiver = net.receivers.get(url.hostname);
    if (!receiver) throw new TypeError(`fetch failed: no fake receiver for ${url.hostname}`);
    const body = await req.text();
    net.seen.push({ url: req.url, method: req.method, headers: Object.fromEntries(req.headers.entries()), body });
    return receiver(new Request(req.url, { method: req.method, headers: req.headers, ...(body ? { body } : {}) }));
  };
  globalThis.fetch = fake as typeof fetch;
  return net;
}
