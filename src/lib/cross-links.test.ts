// A link from one product's page to another product must be `crossLink`, which answers null in an
// edition without that product; `linkTo` throws there, and a throw during render takes the page
// down. This reads the source, so a new cross-product `linkTo` fails here, in every edition's place.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ROUTES as AGENTS } from '../editions/agents/routes';
import { ROUTES as OPS } from '../editions/ops/routes';

const SRC = resolve(import.meta.dirname, '..');

/** Where each product's own pages are: there, the product's screens exist whenever the page does. */
const HOME: Readonly<Record<string, readonly string[]>> = {
  magnus: ['modules/magnus/'],
  ardentstudio: ['modules/studio/'],
  cindertrace: ['modules/security/'],
  emberpath: ['pages/'],
  hivemem: ['modules/workspaces/', 'modules/memory-operations/', 'pages/'],
  hiveskills: ['modules/skills/'],
  chattermost: ['modules/chat/'],
  oathweave: ['modules/iam/', 'pages/'],
  embermend: ['modules/embermend/'],
};
/** Each search source links to its own product, and is asked only where that product is installed. */
const SOURCES_OF_ONE_PRODUCT = ['lib/record-sources.ts'];
/** linkTo itself, whose comment gives examples. */
const DEFINITION = 'lib/routes.ts';

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const calls = sourceFiles(SRC).flatMap((path) => {
  const file = relative(SRC, path).replaceAll('\\', '/');
  return [...readFileSync(path, 'utf8').matchAll(/\blinkTo\(\s*['"]([\w-]+)['"]\s*,\s*['"]([^'"]+)['"]/g)].map((match) => ({ file, product: match[1]!, screen: match[2]! }));
});

describe('links between products', () => {
  it('finds the linkTo calls it checks', () => {
    expect(calls.length).toBeGreaterThan(10);
  });

  it('uses linkTo only for a product\'s own pages and for screens every edition has', () => {
    const everywhere = (id: string) => [OPS, AGENTS].every((routes) => routes.some((route) => route.id === id));
    const wrong = calls.filter(({ file, product, screen }) => {
      if (file === DEFINITION || SOURCES_OF_ONE_PRODUCT.includes(file)) return false;
      if (product === 'hive') return !everywhere(screen);
      if (product === 'agents') return !everywhere('agents');
      return !(HOME[product] ?? []).some((home) => file.startsWith(home));
    });
    expect(wrong.map(({ file, product, screen }) => `${file}: linkTo('${product}', '${screen}') must be crossLink`)).toEqual([]);
  });
});

describe('crossLink', () => {
  it('is linkTo in the suite edition, which has every product', async () => {
    const { crossLink, linkTo } = await import('./routes');
    expect(crossLink('hivemem', 'memories', { agent: 'a' })).toBe(linkTo('hivemem', 'memories', { agent: 'a' }));
    expect(crossLink('magnus', '/nodes/:nodeId', { nodeId: 'n1' })).toBe('/fleet/nodes/n1');
    expect(crossLink('cindertrace', 'case', { caseId: 'c1' })).toBe('/security-fusion/cases/c1');
    expect(() => crossLink('magnus', '/no-such-page')).toThrow('Unknown Magnus page');
  });

  it('answers null in the Ops edition for an Agent server product, and an address for its own', async () => {
    vi.resetModules();
    vi.doMock('@edition/routes', () => import('../editions/ops/routes'));
    const { crossLink } = await import('./routes');
    expect(crossLink('hivemem', 'memories')).toBeNull();
    expect(crossLink('emberpath', 'traces', { trace: 't1' })).toBeNull();
    expect(crossLink('hiveskills', 'skills')).toBeNull();
    expect(crossLink('chattermost', 'chat')).toBeNull();
    expect(crossLink('magnus', '/nodes')).toBe('/fleet/nodes');
    expect(crossLink('ardentstudio', 'project', { projectId: 'p1' })).toBe('/studio/p/p1');
    expect(crossLink('agents', 'agent', { agentRef: 'n~p' })).toBe('/agents/n~p');
    vi.doUnmock('@edition/routes');
  });

  it('answers null in the Agents edition for an Ops server product, and an address for its own', async () => {
    vi.resetModules();
    vi.doMock('@edition/routes', () => import('../editions/agents/routes'));
    const { crossLink } = await import('./routes');
    expect(crossLink('magnus', '/nodes/:nodeId', { nodeId: 'n1' })).toBeNull();
    expect(crossLink('ardentstudio', 'project', { projectId: 'p1' })).toBeNull();
    expect(crossLink('cindertrace', 'case', { caseId: 'c1' })).toBeNull();
    expect(crossLink('oathweave', 'iam-users')).toBeNull();
    expect(crossLink('embermend', 'embermend')).toBeNull();
    expect(crossLink('hivemem', 'memories')).toBe('/?page=memories');
    expect(crossLink('agents', 'agent', { agentRef: 'n~p' })).toBe('/agents/n~p');
    vi.doUnmock('@edition/routes');
  });
});

it('checks the target pages of cross-server product pointers against the Agents routes', async () => {
  const { agentPages } = await import('./product-location');
  for (const [product, screen] of [...Object.entries(agentPages), ['emberpath', 'keys'], ['emberpath', 'traces']]) {
    expect(AGENTS.some(route => route.product === product && route.id === screen)).toBe(true);
  }
  const uses = sourceFiles(SRC).flatMap(file => [...readFileSync(file, 'utf8')
    .matchAll(/<ProductLocation\s+product="([\w-]+)"/g)].map(match => match[1]));
  expect(uses).toEqual(expect.arrayContaining(['emberpath', 'hiveskills', 'hivemem', 'magnus']));
  for (const product of uses) expect([...Object.keys(agentPages), 'magnus', 'ardentstudio']).toContain(product);
});
