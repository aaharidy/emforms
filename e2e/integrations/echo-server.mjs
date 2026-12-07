// E2E echo receiver (test-only): records every request; GET /__requests lists them, POST /__reset clears them.
// Port from ECHO_PORT (default 5020). Started by hand next to the playground; never deployed.
import { createServer } from 'node:http';

const port = Number(process.env.ECHO_PORT ?? 5020);
/** Recorded requests. */
let seen = [];

createServer((req, res) => {
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    if (req.url === '/__requests') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(seen));
      return;
    }
    if (req.url === '/__reset') {
      seen = [];
      res.writeHead(204).end();
      return;
    }
    seen.push({ url: req.url, method: req.method, headers: req.headers, body: Buffer.concat(chunks).toString('utf8') });
    res.writeHead(202, { 'content-type': 'application/json' });
    res.end('{"received":true}');
  });
}).listen(port, '127.0.0.1', () => process.stdout.write(`echo receiver on http://127.0.0.1:${port}\n`));
