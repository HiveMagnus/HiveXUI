// The shared route code over the Agents edition's table: what `@edition/routes` is in that build.
import { describe, expect, it, vi } from 'vitest';

vi.mock('@edition/routes', () => import('../editions/agents/routes'));

import { knownAddress, navProducts, resolveDeepLink, viewAvailable, visibleNavGroups } from './navigation';
import { linkTo, routeFor, ROUTES } from './routes';

const EVERYTHING = () => true;

describe('the shared route code in the Agents edition', () => {
  it('reads the edition\'s table', () => {
    expect(ROUTES.map((route) => route.id)).not.toContain('magnus');
    expect(routeFor('magnus')).toBeUndefined();
    expect(routeFor('studio')).toBeUndefined();
    expect(routeFor('routers')?.title).toBe('Routers');
  });

  it('shows only its own products in the sidebar, whatever the runtime lists', () => {
    expect(navProducts(visibleNavGroups(EVERYTHING)).map((product) => product.label)).toEqual(['Hive', 'Emberpath', 'HiveMem', 'HiveSkills', 'ChatterMost', 'System']);
  });

  it('links to its own screens and refuses a link to a product it lacks', () => {
    expect(linkTo('emberpath', 'providers')).toBe('/?page=providers');
    expect(linkTo('agents', 'agent', { agentRef: 'node-1~lead' })).toBe('/agents/node-1~lead');
    expect(() => linkTo('magnus', '/nodes')).toThrow('Unknown Magnus page');
    expect(() => linkTo('ardentstudio', 'projects')).toThrow('Unknown ardentstudio screen');
    expect(() => linkTo('oathweave', 'iam-users')).toThrow('Unknown oathweave screen');
  });

  it('lands an address of a product it lacks on the overview and never follows one from data', () => {
    expect(viewAvailable('magnus', EVERYTHING)).toBe(false);
    expect(resolveDeepLink({ pathname: '/', search: '?page=magnus' }, EVERYTHING)).toMatchObject({ view: 'hive', url: '/' });
    expect(resolveDeepLink({ pathname: '/', search: '?page=iam-users' }, EVERYTHING)).toMatchObject({ view: 'hive', url: '/' });
    expect(resolveDeepLink({ pathname: '/', search: '?page=memories' }, EVERYTHING)).toEqual({ view: 'memories', url: null });
    expect(knownAddress('/fleet/nodes', EVERYTHING)).toBeNull();
    expect(knownAddress('/studio', EVERYTHING)).toBeNull();
    expect(knownAddress('/?page=memories', EVERYTHING)).toBe('/?page=memories');
  });
});
