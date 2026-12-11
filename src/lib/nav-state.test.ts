// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { filterNav, readNavHidden, writeNavHidden } from './nav-state';

const entries = [
  { product: 'Magnus', section: 'Fleet', item: { label: 'Nodes' } },
  { product: 'Magnus', section: 'Operations', item: { label: 'Fleet incidents' } },
  { product: 'Oathweave', section: 'Oathweave', item: { label: 'Users' } },
];

describe('the sidebar filter', () => {
  it('finds a page by its own name, its section or its product, whatever the case', () => {
    expect(filterNav(entries, 'nod').map(({ item }) => item.label)).toEqual(['Nodes']);
    expect(filterNav(entries, 'FLEET').map(({ item }) => item.label)).toEqual(['Nodes', 'Fleet incidents']);
    expect(filterNav(entries, 'oath').map(({ item }) => item.label)).toEqual(['Users']);
  });
  it('needs every word to match', () => {
    expect(filterNav(entries, 'magnus incidents').map(({ item }) => item.label)).toEqual(['Fleet incidents']);
    expect(filterNav(entries, 'magnus users')).toEqual([]);
  });
  it('finds nothing for an empty box', () => {
    expect(filterNav(entries, '   ')).toEqual([]);
  });
});

describe('putting the sidebar away', () => {
  beforeEach(() => localStorage.clear());
  it('is off until chosen, and remembered', () => {
    expect(readNavHidden()).toBe(false);
    writeNavHidden(true);
    expect(readNavHidden()).toBe(true);
    writeNavHidden(false);
    expect(readNavHidden()).toBe(false);
  });
});
