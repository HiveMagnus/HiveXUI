import { readFileSync } from 'node:fs';
import { CINDERTRACE_PAGES, SECURITY_PREFIX } from '../../../lib/route-pages';
import { matchSubroute } from '../../../lib/route-table';
import { toConsolePath, toFleetHref } from '../paths';
import { describe, expect, it } from 'vitest';
import { activeMagnusNavPath, MAGNUS_NAV, visibleMagnusNav } from '../nav';
import { fleetRoutes } from './fleet';
import { hasRoute, MAGNUS_ROUTES, matchRoute, routeRefusal, type MagnusRoute } from './index';

const load = async () => ({ default: () => null });
const route = (path: string): MagnusRoute => ({ path, title: path, load });

describe('route matching', () => {
  const routes = [route('/nodes/:nodeId'), route('/nodes/tags'), route('/nodes'), route('/')];
  it('finds the root, static and parameter routes, and decodes parameters', () => {
    expect(matchRoute('/', routes)?.route.path).toBe('/');
    expect(matchRoute('/nodes', routes)?.route.path).toBe('/nodes');
    expect(matchRoute('/nodes/a%20b', routes)).toMatchObject({ route: { path: '/nodes/:nodeId' }, params: { nodeId: 'a b' } });
  });
  it('prefers a literal path to a parameter, in any file order', () => {
    expect(matchRoute('/nodes/tags', routes)?.route.path).toBe('/nodes/tags');
  });
  it('does not match a longer path or a malformed parameter', () => {
    expect(matchRoute('/nodes/a/b', routes)).toBeNull();
    expect(matchRoute('/nodes/%zz', routes)).toBeNull();
    expect(matchRoute('/other', routes)).toBeNull();
  });
});

describe('the route files', () => {
  it('declare each path once, without the /fleet prefix', () => {
    const paths = MAGNUS_ROUTES.map((item) => item.path);
    expect(new Set(paths).size).toBe(paths.length);
    expect(paths.filter((path) => /^\/fleet(\/|$)/.test(path))).toEqual([]);
  });
  it('load each page from its own dynamic import', () => {
    for (const item of fleetRoutes) expect(item.load.toString()).toContain('import');
  });
  it('give every list page an entry in the one navigation file', () => {
    const listed = new Set(MAGNUS_NAV.flatMap((section) => section.items.map((item) => item.path)));
    const lists = MAGNUS_ROUTES.filter((item) => !item.path.includes(':')).map((item) => item.path);
    expect(lists.filter((path) => !listed.has(path))).toEqual([]);
  });
  it('accounts for every former page and compares its role grant with the public migration table', () => {
    const guide = readFileSync(new URL('../PORTING.md', import.meta.url), 'utf8');
    const pages = [...guide.matchAll(/^\| `(\/[^\n`]*)` \| `([^\n`]+)` \| ([^|\n]+) \|$/gm)];
    expect(pages).toHaveLength(49);
    expect(new Set(pages.map(row => row[1])).size).toBe(49);
    const mapped = new Set<string>();
    const retired: string[] = [];
    const counts = { ADMIN: 0, OPERATOR: 0, VIEWER: 0, Cindertrace: 0, Oathweave: 0 };
    const example = (path: string) => path.replace(/\[(\w+)\]/g, 'sample-$1');
    for (const [, previous, target, access] of pages) {
      const source = example(previous!);
      const destination = example(target!);
      if (access === 'None') {
        retired.push(source);
        expect(target).toBe('Retired');
        expect(hasRoute(source)).toBe(false);
      } else if (access === 'Oathweave') {
        expect([source, destination]).toEqual(['/login', 'Suite sign-in']);
        expect(hasRoute(source)).toBe(false);
        counts.Oathweave++;
      } else if (access === 'Cindertrace') {
        expect(hasRoute(source)).toBe(false);
        expect(toFleetHref(source)).toBe(destination);
        expect(matchSubroute(SECURITY_PREFIX, CINDERTRACE_PAGES, destination), destination).toBeTruthy();
        counts.Cindertrace++;
      } else {
        expect(toFleetHref(source), source).toBe(destination);
        const found = matchRoute(toConsolePath(destination));
        expect(found, destination).toBeTruthy();
        const path = previous!.replace(/\[(\w+)\]/g, ':$1');
        expect(found!.route.path).toBe(path === '/webhooks/new' ? '/webhooks/:id' : path);
        mapped.add(found!.route.path);
        for (const role of ['ADMIN', 'OPERATOR', 'VIEWER'] as const) {
          const allowed = !routeRefusal(found!.route, { role, hermes: true });
          expect(allowed, role + ' ' + source).toBe(access!.split(' ').includes(role));
          if (allowed) counts[role]++;
        }
      }
    }
    expect(counts).toEqual({ ADMIN: 38, OPERATOR: 29, VIEWER: 26, Cindertrace: 8, Oathweave: 1 });
    expect(retired).toEqual(['/hermes-security', '/orchestra/web-gateway']);
    expect(MAGNUS_ROUTES.filter(route => !mapped.has(route.path)).map(route => route.path)).toEqual(['/orchestra/skill-captures']);
    expect(matchRoute('/webhooks/new')?.params).toEqual({ id: 'new' });
    expect(hasRoute('/nodes?page=2')).toBe(true);
  });
});

describe('the sidebar data', () => {
  const sections = [
    { label: 'Fleet', items: [{ path: '/nodes', label: 'Nodes', icon: 'Server' as const }, { path: '/', label: 'Overview', icon: 'Gauge' as const, roles: ['ADMIN'] as const }, { path: '/not-ported', label: 'Later', icon: 'Book' as const }] },
    { label: 'Hermes', capability: 'hermes' as const, items: [{ path: '/mission-control', label: 'Control', icon: 'Gauge' as const }] },
    { label: 'Nothing yet', items: [{ path: '/not-ported', label: 'Later', icon: 'Book' as const }] },
  ];
  it('shows only ported pages and drops empty sections', () => {
    const visible = visibleMagnusNav({ role: 'ADMIN', hermes: false }, sections);
    expect(visible.map((section) => section.label)).toEqual(['Fleet']);
    expect(visible[0]!.items.map((item) => item.path)).toEqual(['/nodes', '/']);
  });
  it('hides Hermes sections unless the capability is true', () => {
    expect(visibleMagnusNav({ role: 'VIEWER' }, sections).map((section) => section.label)).toEqual(['Fleet']);
    expect(visibleMagnusNav({ role: 'VIEWER', hermes: true }, sections).map((section) => section.label)).toEqual(['Fleet', 'Hermes']);
  });
  it('hides role-limited pages until the session says otherwise', () => {
    expect(visibleMagnusNav({}, sections)[0]!.items.map((item) => item.path)).toEqual(['/nodes']);
    expect(visibleMagnusNav({ role: 'VIEWER' }, sections)[0]!.items.map((item) => item.path)).toEqual(['/nodes']);
  });
  it('lights the longest matching entry, and the root only on the root', () => {
    expect(activeMagnusNavPath('/')).toBe('/');
    expect(activeMagnusNavPath('/nodes/abc')).toBe('/nodes');
    expect(activeMagnusNavPath('/anomalies/remediation')).toBe('/anomalies/remediation');
    expect(activeMagnusNavPath('/anomalies/abc')).toBe('/anomalies');
    expect(activeMagnusNavPath('/nodesque')).toBeNull();
  });
  it('removes what the owner removed: terminal, federation, control nodes, the login page, Cindertrace and the Hermes proxy report', () => {
    const paths = MAGNUS_NAV.flatMap((section) => section.items.map((item) => item.path));
    for (const path of ['/login', '/security-fusion', '/orchestra/web-gateway', '/hermes-security', '/terminal', '/federation']) expect(paths).not.toContain(path);
  });
});
