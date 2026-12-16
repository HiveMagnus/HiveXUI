// Uses the click-through demo (docs/DEMO.md) as a visitor does: both published builds, served with
// their published headers and no request interception. `npm run e2e:demo`.
//
// The two demos link to each other by their public names, so the browser resolves those names to
// this machine and the servers use a certificate made for the run.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';

const OPS = 4341;
const AGENTS = 4342;
const directory = join(import.meta.dirname, 'output', 'demo-tls');
const cert = join(directory, 'cert.pem');
const key = join(directory, 'key.pem');
if (!existsSync(cert)) {
  mkdirSync(directory, { recursive: true });
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=hive-demo-test', '-keyout', key, '-out', cert], { stdio: 'ignore' });
}
const serve = (edition: string, port: number) => ({
  command: `node demo/serve.mjs dist-demo/${edition} ${port} --cert ${cert} --key ${key}`,
  url: `https://127.0.0.1:${port}/`,
  ignoreHTTPSErrors: true,
  reuseExistingServer: false,
});

export default defineConfig({
  testDir: 'e2e/demo',
  testMatch: '*.spec.ts',
  fullyParallel: true,
  timeout: 300_000,
  reporter: [['list']],
  webServer: [serve('ops', OPS), serve('agents', AGENTS)],
  use: {
    browserName: 'chromium',
    ignoreHTTPSErrors: true,
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
    locale: 'en-US',
    launchOptions: { args: [`--host-resolver-rules=MAP demo-ops.hivemagnus.com:443 127.0.0.1:${OPS},MAP demo-agents.hivemagnus.com:443 127.0.0.1:${AGENTS}`] },
  },
});
