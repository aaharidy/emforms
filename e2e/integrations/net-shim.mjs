// E2E network shim (test-only, loaded with `node --import` into the playground dev server).
// EmDash's ctx.http refuses loopback hosts, so the e2e webhook uses a public-looking name, `*.e2e.example.test`.
// This shim answers the SSRF guard's DNS-over-HTTPS lookups for that suffix with a public address and sends those
// requests to the local echo receiver. Every other request goes to the real network unchanged, so the SSRF guard
// still runs in full (a private IP or localhost URL is still refused).
const suffix = '.e2e.example.test';
const echo = `http://127.0.0.1:${process.env.ECHO_PORT ?? 5020}`;
const realFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (url.origin === 'https://cloudflare-dns.com' && url.searchParams.get('name')?.endsWith(suffix)) {
    const answer = url.searchParams.get('type') === 'A' ? [{ type: 1, data: '93.184.215.14' }] : [];
    return Response.json({ Status: 0, Answer: answer });
  }
  if (url.hostname.endsWith(suffix)) {
    const req = new Request(input, init);
    const body = req.method === 'GET' ? undefined : await req.text();
    return realFetch(`${echo}${url.pathname}${url.search}`, { method: req.method, headers: req.headers, body });
  }
  return realFetch(input, init);
};
