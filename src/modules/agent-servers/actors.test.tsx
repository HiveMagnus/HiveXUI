// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { button, click, mount, settle, stubApi, stubBrowser, type Mounted } from '../magnus/test-dom';
import { OpsActorsPage } from './actors';

let view: Mounted | undefined;
afterEach(async () => {
  await view?.unmount();
  view = undefined;
  vi.unstubAllGlobals();
});

const page = (permissions: string[]) => <OpsActorsPage view="actors" currentUser={{ username: 'viewer', id: 'reader', permissions }}
  onNavigate={() => {}} onAuthExpired={() => {}} />;

it('uses the operator grant on one active server and drops destinations on suspension and outage', async () => {
  stubBrowser();
  let suspended = false;
  let offline = false;
  const root = '/api/iam/installations';
  const api = stubApi(({ path }) => {
    if (path === root) return offline ? new Response(null, { status: 503 }) : {
      data: ['one', 'two'].map(id => ({ id, origin: 'https://' + id + '.example.com', keyFingerprint: '0123:4567:89ab:cdef',
        products: ['emberpath', 'hivemem'], status: suspended && id === 'one' ? 'suspended' : 'active' })), nextCursor: null };
    if (path === '/api/iam/roles') return { roles: [] };
    if (path === root + '/one/access') return { id: 'one', permissions: ['router:keys:read', 'hivemem:admin:all'] };
    if (path === root + '/two/access') return new Response(null, { status: 404 });
    if (path.endsWith('/roles')) return { accessMode: 'explicit', assignments: [{ userId: 'subject-a', roleId: 'role-a' }], nextCursor: null };
    return undefined;
  });
  vi.stubGlobal('fetch', api.request);
  view = await mount(page(['iam:clients:read', 'iam:roles:read']));
  await settle();
  const container = view.container;
  const select = async (id: string) => {
    await act(async () => {
      const server = container.querySelector('select')!;
      server.value = id;
      server.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await settle();
  };
  const links = () => [...container.querySelectorAll('a')].map(a => a.href);
  expect(links()).toEqual([]);
  await select('one');
  expect(links()).toEqual(['https://one.example.com/?page=keys', 'https://one.example.com/?page=memories']);
  expect(container.textContent).toContain('subject-a');
  expect(container.textContent).toContain('role-a');
  await select('two');
  expect(links()).toEqual([]);
  expect(container.textContent).toContain('No verified access');
  await select('one');
  suspended = true;
  await click(button('Refresh', container));
  await settle();
  expect(links()).toEqual([]);
  expect(container.textContent).not.toContain('subject-a');
  offline = true;
  await click(button('Refresh', container));
  await settle();
  expect(container.textContent).toContain('directory unavailable');
  expect(links()).toEqual([]);
  expect(api.mutations()).toEqual([]);
});

it('does not request the directory without role read permission', async () => {
  stubBrowser();
  const request = vi.fn();
  vi.stubGlobal('fetch', request);
  view = await mount(page(['iam:clients:read']));
  await settle();
  expect(view.container.textContent).toContain('requires permission');
  expect(request).not.toHaveBeenCalled();
});
