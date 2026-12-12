// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { mount, settle, type Mounted } from '../modules/magnus/test-dom';
import { ProductLocation } from './product-location';

const mocks = vi.hoisted(() => ({ brand: { edition: 'ops' }, list: vi.fn() }));
vi.mock('@edition/brand', () => ({ BRAND: mocks.brand }));
vi.mock('./runtime', () => ({ opsOrigin: () => 'https://ops.example.com' }));
vi.mock('../modules/agent-servers/api', () => ({ listAgentServers: mocks.list }));
let view: Mounted;
afterEach(async () => {
  await view.unmount();
  mocks.brand.edition = 'ops';
  mocks.list.mockReset();
});
it('links only active servers that carry the requested product, without forwarding Ops parameters', async () => {
  mocks.list.mockResolvedValue(['one', 'two', 'other', 'held'].map(id => ({
    id, origin: 'https://' + id + '.example.com', status: id === 'held' ? 'suspended' : 'active',
    products: id === 'other' ? ['hivemem'] : ['emberpath'],
  })));
  view = await mount(<ProductLocation product="emberpath" view="traces" />);
  await settle();
  expect(Array.from(view.container.querySelectorAll('a'), a => a.href)).toEqual([
    'https://one.example.com/?page=traces', 'https://two.example.com/?page=traces',
  ]);
});
it('distinguishes a directory failure from a missing product', async () => {
  mocks.list.mockRejectedValue(new Error('offline'));
  view = await mount(<ProductLocation product="hivemem" />);
  await settle();
  expect(view.container.textContent).toContain('directory unavailable');
});
it('directs Agents users to Ops for identity without making an admin call', async () => {
  mocks.brand.edition = 'agents';
  view = await mount(<ProductLocation product="magnus" />);
  expect(view.container.textContent).toContain('identity comes from Ops');
  expect(view.container.querySelector('a')?.href).toBe('https://ops.example.com/');
  expect(mocks.list).not.toHaveBeenCalled();
});
