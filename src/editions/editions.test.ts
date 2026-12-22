import { describe, expect, it } from 'vitest';
import { gateOpen, type ScreenRoute } from '../lib/route-table';
import type { Product } from '../lib/transport';
import { BRAND as agentsBrand } from './agents/brand';
import * as agentsProducts from './agents/products';
import { ROUTES as AGENTS } from './agents/routes';
import { demoModules, EDITION_EXCLUDES, excludedModules } from './boundary';
import { BRAND as opsBrand } from './ops/brand';
import * as opsProducts from './ops/products';
import { ROUTES as OPS } from './ops/routes';
import { BRAND as suiteBrand } from './suite/brand';
import * as suiteProducts from './suite/products';
import { ROUTES as SUITE } from './suite/routes';
import { EDITIONS, parseEdition } from './types';

const ids = (routes: readonly ScreenRoute[]) => routes.map((route) => route.id);
const ALL_PRODUCTS: readonly Product[] = ['emberpath', 'oathweave', 'hivemem', 'hiveskills', 'cindertrace', 'chattermost', 'magnus', 'ardentstudio', 'embermend', 'hive-registry'];

describe('the edition route tables', () => {
  it('keeps the suite edition as the one UI: every screen, in the order the sidebar has always had', () => {
    expect(ids(SUITE)).toEqual([
      'hive', 'incidents', 'inbox', 'setup', 'software', 'magnus', 'studio', 'agents',
      'iam-overview', 'account', 'iam-users', 'iam-roles', 'iam-service-accounts', 'iam-clients', 'iam-sessions', 'iam-system-users', 'iam-security', 'iam-audit', 'actors',
      'routers', 'providers', 'routing', 'testing', 'traces', 'keys', 'audit',
      'memories', 'workspaces', 'engineering-memory', 'skills', 'skills-signatures', 'embermend', 'security', 'chat', 'docs', 'settings',
    ]);
  });

  it('gives Ops the installation, Magnus, Studio, Oathweave, Actors, Embermend, Cindertrace and Incidents', () => {
    expect(ids(OPS)).toEqual([
      'hive', 'incidents', 'inbox', 'setup', 'software', 'agent-servers', 'magnus', 'studio', 'agents',
      'iam-overview', 'account', 'iam-users', 'iam-roles', 'iam-service-accounts', 'iam-clients', 'iam-sessions', 'iam-system-users', 'iam-security', 'iam-audit', 'actors',
      'embermend', 'security', 'docs', 'settings',
    ]);
  });

  it('gives Agents its own installation, Emberpath, HiveMem, HiveSkills and ChatterMost', () => {
    expect(ids(AGENTS)).toEqual([
      'hive', 'inbox', 'setup', 'software', 'agents',
      'routers', 'providers', 'routing', 'testing', 'traces', 'keys', 'audit',
      'memories', 'workspaces', 'engineering-memory', 'skills', 'skills-signatures', 'chat', 'docs', 'settings',
    ]);
  });

  it('keeps shared routes in Suite order and reserves Agent servers for Ops', () => {
    for (const routes of [OPS, AGENTS] as const) {
      const entries: readonly ScreenRoute[] = routes.filter(route => route.id !== 'agent-servers');
      for (const route of entries) {
        const shared = SUITE.find(item => item.id === route.id);
        if (routes === OPS && route.id === 'incidents')
          expect(route).toEqual({ ...shared, title: 'Oathweave incidents' });
        else if (routes === OPS && route.id === 'actors')
          expect(route.gate).toEqual({ all: ['oathweave'] });
        else expect(route).toBe(shared);
      }
      expect(ids(entries)).toEqual(ids(SUITE).filter((id) => ids(entries).includes(id)));
    }
  });

  it('has the installation screens, Inbox and Agent 360 in both, and splits every product screen between them', () => {
    const both = ids(OPS).filter((id) => ids(AGENTS).includes(id));
    expect(both).toEqual(['hive', 'inbox', 'setup', 'software', 'agents', 'docs', 'settings']);
    expect([...new Set([...ids(OPS), ...ids(AGENTS)])].sort()).toEqual([...ids(SUITE), 'agent-servers'].sort());
  });

  it('shows no screen of a product its edition lacks', () => {
    for (const [routes, has] of [[OPS, opsProducts.editionHas], [AGENTS, agentsProducts.editionHas]] as const)
      for (const route of routes as readonly ScreenRoute[]) expect(route.product === 'hive' || has(route.product), route.id).toBe(true);
  });

  it('can open every screen with its own products', () => {
    const closed = (routes: readonly ScreenRoute[], has: (product: Product) => boolean) => routes.filter((route) => !gateOpen(route.gate, has)).map((route) => route.id);
    expect(closed(SUITE, suiteProducts.editionHas)).toEqual([]);
    expect(closed(AGENTS, agentsProducts.editionHas)).toEqual([]);
    expect(closed(OPS, opsProducts.editionHas)).toEqual([]);
    expect(OPS.find(route => route.id === 'actors')!.component).not.toBe(SUITE.find(route => route.id === 'actors')!.component);
  });

  it('opens Agent 360 over each edition\'s own products only', () => {
    const sources = (has: (product: Product) => boolean) => (SUITE.find((route) => route.id === 'agents')!.gate.any as readonly Product[]).filter(has);
    expect(sources(opsProducts.editionHas)).toEqual(['magnus', 'ardentstudio', 'cindertrace']);
    expect(sources(agentsProducts.editionHas)).toEqual(['hivemem', 'emberpath', 'hiveskills']);
  });
});

describe('the edition products', () => {
  it('counts every product in the suite edition', () => {
    expect(ALL_PRODUCTS.filter(suiteProducts.editionHas)).toEqual(ALL_PRODUCTS);
  });

  it('splits the products between Ops and Agents, with the Hive Registry read by both', () => {
    expect(ALL_PRODUCTS.filter(opsProducts.editionHas)).toEqual(['oathweave', 'cindertrace', 'magnus', 'ardentstudio', 'embermend', 'hive-registry']);
    expect(ALL_PRODUCTS.filter(agentsProducts.editionHas)).toEqual(['emberpath', 'hivemem', 'hiveskills', 'chattermost', 'hive-registry']);
  });

  it('leaves Magnus out of Agents and the chat invite page out of Ops', () => {
    expect(agentsProducts.loadMagnusSession).toBeNull();
    expect(agentsProducts.loadInboxMagnusReads).toBeNull();
    expect(agentsProducts.ChatInviteRedemption).not.toBeNull();
    expect(opsProducts.loadMagnusSession).not.toBeNull();
    expect(opsProducts.ChatInviteRedemption).toBeNull();
    expect(suiteProducts.loadMagnusSession).not.toBeNull();
    expect(suiteProducts.ChatInviteRedemption).not.toBeNull();
  });
});

describe('the brand module', () => {
  it('keeps today\'s names in the suite edition', () => {
    expect(suiteBrand).toEqual({
      edition: 'suite',
      name: 'HiveXUI',
      home: 'HiveXUI · Hive:Magnus',
      description: 'The Hive:Magnus console for identity, memory, models, skills, security and chat.',
      eyebrow: 'Hive:Magnus',
      sidebar: { title: 'HiveXUI', subtitle: 'Unified Control' },
      server: null,
    });
  });

  it('says which server the Ops and the Agents UI are, and points each at the other kind', () => {
    expect(opsBrand.server).toEqual({ label: 'Ops server', link: { label: 'Agent servers', view: 'agent-servers' } });
    expect(OPS.map((route) => route.id)).toContain('agent-servers');
    expect(agentsBrand.server).toEqual({ label: 'Agent server', link: { label: 'Open Ops', ops: true } });
  });

  it('names the other editions Hive:Magnus Ops and Hive:Magnus Agents', () => {
    expect(opsBrand).toMatchObject({ edition: 'ops', name: 'Hive:Magnus Ops', home: 'Hive:Magnus Ops', eyebrow: 'Hive:Magnus Ops', sidebar: { title: 'Hive:Magnus', subtitle: 'Ops' } });
    expect(agentsBrand).toMatchObject({ edition: 'agents', name: 'Hive:Magnus Agents', home: 'Hive:Magnus Agents', eyebrow: 'Hive:Magnus Agents', sidebar: { title: 'Hive:Magnus', subtitle: 'Agents' } });
  });

  it('has one brand per edition, each with every name filled in', () => {
    const brands = [suiteBrand, opsBrand, agentsBrand];
    expect(brands.map((brand) => brand.edition)).toEqual([...EDITIONS]);
    for (const brand of brands)
      for (const text of [brand.name, brand.home, brand.description, brand.eyebrow, brand.sidebar.title, brand.sidebar.subtitle]) expect(text.trim()).not.toBe('');
  });
});

describe('the build setting', () => {
  it('defaults to the Ops edition and refuses a name it does not know', () => {
    expect(parseEdition(undefined)).toBe('ops');
    expect(parseEdition('')).toBe('ops');
    expect(parseEdition('suite')).toBe('suite');
    expect(parseEdition('ops')).toBe('ops');
    expect(parseEdition('agents')).toBe('agents');
    expect(() => parseEdition('Ops')).toThrow(/HIVEXUI_EDITION must be one of suite, ops, agents/);
  });
});

describe('the bundle boundary', () => {
  it('finds demo and test code, which no product build may hold', () => {
    const files = ['demo/main.ts', 'e2e/a11y/mock-runtime.ts', 'src/modules/studio/test-fixtures.ts', 'src/app.tsx', 'node_modules/demo/index.js'].map((file) => `/repo/${file}`);
    expect(demoModules(files, '/repo')).toEqual(['demo/main.ts', 'e2e/a11y/mock-runtime.ts', 'src/modules/studio/test-fixtures.ts']);
  });
  const root = '/work/hivexui';
  const modules = [
    `${root}/src/modules/magnus/index.tsx`, `${root}/src/modules/studio/paths.ts`, `${root}/src/modules/chat/index.tsx?v=1`, `${root}/src/modules/skills/api.ts`,
    `${root}/src/modules/skills/index.tsx`, `${root}/src/pages/routers.tsx`, `${root}/src/pages/audit.tsx`, `${root}/src/pages/iam/audit.tsx`, `${root}/src/pages/routing.tsx`,
    `${root}/src/lib/memory-api.ts`, `${root}/node_modules/react/index.js`, '\0virtual:module', '/elsewhere/src/modules/magnus/index.tsx',
  ];

  it('excludes nothing from the suite edition', () => {
    expect(EDITION_EXCLUDES.suite).toEqual([]);
    expect(excludedModules('suite', modules, root)).toEqual([]);
  });

  it('finds Magnus and Studio modules in an Agents bundle', () => {
    expect(excludedModules('agents', modules, root)).toEqual(['src/modules/magnus/index.tsx', 'src/modules/studio/paths.ts']);
  });

  it('finds the Agent server products\' pages in an Ops bundle, and allows the one client Magnus uses', () => {
    expect(excludedModules('ops', modules, root)).toEqual(['src/modules/chat/index.tsx', 'src/modules/skills/index.tsx', 'src/pages/audit.tsx', 'src/pages/routers.tsx', 'src/pages/routing.tsx']);
  });
});

it('labels the Ops incident source and keeps local authentication out of Agents', async () => {
  const { ROUTES } = await import('./ops/routes');
  expect(ROUTES.find(route => route.id === 'incidents')?.title).toBe('Oathweave incidents');
  expect(excludedModules('agents', ['/fixture/src/components/local-shell.tsx'], '/fixture')).toEqual(['src/components/local-shell.tsx']);
  expect((await import('./agents/local-shell')).LocalShell).toBeNull();
});
