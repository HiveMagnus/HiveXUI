// The shared route code over the Ops edition's table: what `@edition/routes` is in that build.
import { describe, expect, it, vi } from 'vitest';

vi.mock('@edition/routes', () => import('../editions/ops/routes'));

import { knownAddress, navProducts, resolveDeepLink, visibleNavGroups } from './navigation';
import { linkTo, routeFor } from './routes';

const EVERYTHING = () => true;

describe('the shared route code in the Ops edition', () => {
  it('shows only its own products in the sidebar, whatever the runtime lists', () => {
    expect(navProducts(visibleNavGroups(EVERYTHING)).map((product) => product.label)).toEqual(['Hive', 'Magnus', 'Studio', 'Oathweave', 'Embermend', 'Cindertrace', 'System']);
  });

  it('keeps Magnus and Studio addresses working through their route entries', () => {
    expect(linkTo('magnus', '/nodes/:nodeId', { nodeId: 'n1' })).toBe('/fleet/nodes/n1');
    expect(() => linkTo('magnus', '/no-such-page')).toThrow('Unknown Magnus page');
    expect(linkTo('ardentstudio', 'project', { projectId: 'p 1' })).toBe('/studio/p/p%201');
    expect(knownAddress('/fleet/nodes', EVERYTHING)).toBe('/fleet/nodes');
    expect(knownAddress('/fleet/no-such-page', EVERYTHING)).toBeNull();
    expect(routeFor('studio')?.open).toBeTypeOf('function');
  });

  it('has no screen for an Agent server product', () => {
    expect(routeFor('chat')).toBeUndefined();
    expect(() => linkTo('hivemem', 'memories')).toThrow('Unknown hivemem screen');
    expect(resolveDeepLink({ pathname: '/', search: '?page=routers' }, EVERYTHING)).toMatchObject({ view: 'hive', url: '/' });
  });
});
