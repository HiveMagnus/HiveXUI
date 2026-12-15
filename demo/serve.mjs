// Serves a demo build the way a static host does: files, index.html for every other address, and
// the headers in its _headers file, so the Content-Security-Policy is the published one.
//   node demo/serve.mjs dist-demo/ops 4331 [--host 127.0.0.1] [--cert FILE --key FILE]
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createTlsServer } from 'node:https';
import { extname, join, normalize, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { host: { type: 'string', default: '127.0.0.1' }, cert: { type: 'string' }, key: { type: 'string' } } });
const root = resolve(positionals[0] ?? 'dist-demo/ops');
const port = Number(positionals[1] ?? 4331);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8' };

const rules = [];
for (const line of readFileSync(join(root, '_headers'), 'utf8').split('\n')) {
  if (/^\//.test(line)) rules.push({ prefix: line.trim().replace(/\*$/, ''), headers: [] });
  else if (line.trim()) rules.at(-1).headers.push(line.trim().split(/:\s*(.*)/s).slice(0, 2));
}

const handle = (request, response) => {
  const path = normalize(decodeURIComponent(new URL(request.url, 'http://localhost').pathname));
  const wanted = join(root, path);
  const file = wanted.startsWith(root + '/') && path !== '/_headers' && existsSync(wanted) && statSync(wanted).isFile() ? wanted : join(root, 'index.html');
  for (const rule of rules) if (path.startsWith(rule.prefix)) for (const [name, value] of rule.headers) response.setHeader(name, value);
  response.setHeader('Content-Type', TYPES[extname(file)] ?? 'application/octet-stream');
  if (request.method !== 'GET' && request.method !== 'HEAD') return response.writeHead(405).end();
  response.writeHead(200);
  createReadStream(file).pipe(response);
};
const server = values.cert && values.key ? createTlsServer({ cert: readFileSync(values.cert), key: readFileSync(values.key) }, handle) : createServer(handle);
server.listen(port, values.host, () => console.log(`${root} on ${values.cert ? 'https' : 'http'}://${values.host}:${port}/`));
