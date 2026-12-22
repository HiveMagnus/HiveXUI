// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { button, click, mount, settle, stubApi, stubBrowser, type Mounted } from '../magnus/test-dom';
import { OpsActorsPage } from './actors';

vi.mock('../../lib/runtime', async original => ({
  ...await original<typeof import('../../lib/runtime')>(),
  browserIdentity: () => ({}),
}));

let view: Mounted | undefined;
afterEach(async () => {
  await view?.unmount();
  view = undefined;
  vi.unstubAllGlobals();
  history.replaceState(null, "", "/");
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

it('requires both directory and enrollment access, isolates receipts, and ignores URL substitution', async () => {
  stubBrowser();
  history.replaceState(null, '', '/?page=actors&installation=two&actor=actor');
  const base = '/api/iam/enrollments';
  const api = stubApi(({ path }) => {
    if (path === '/api/iam/installations') return {
      data: ['one', 'two'].map(id => ({ id, origin: 'https://' + id + '.example.com',
        keyFingerprint: '0123:4567:89ab:cdef', products: ['emberpath','hivemem'], status: 'active' })), nextCursor: null };
    if (path === '/api/iam/roles') return { roles: [] };
    if (path.endsWith('/roles')) return { accessMode: 'explicit', assignments: [], nextCursor: null };
    if (path.endsWith('/access')) return { id: path.split('/')[4], permissions: [] };
    if (path === base + '/installations') return { installations: ['one'] };
    if (path === base + '?installationId=one') return { installationId: 'one', data: [{
      id: 'actor', label: 'Example actor', kind: 'service-account', status: 'active', sources: ['iam'],
      identifiers: {}, capabilities: ['credential:rotate'], linkedResourceCount: 1, lastActivityAt: null,
      enrollmentStatus: 'active', credentialExpiresAt: null, latestOperation: null, legacyReceiptAvailable: true,
    }] };
    if (path === base + '/actor/receipt?installationId=one')
      return { actorId: 'actor', secrets: { memory: 'synthetic-receipt' }, receiptExpiresAt: '2030-01-01T00:00:00Z' };
  });
  vi.stubGlobal('fetch', api.request);
  view = await mount(page(['iam:clients:read','iam:roles:read','iam:sa:read','iam:sa:write']));
  await settle();
  const select = async (id: string) => {
    const server = view!.container.querySelector('select')!;
    await act(async () => { server.value = id; server.dispatchEvent(new Event('change', { bubbles: true })); });
    await settle();
  };
  expect(api.requests.some(request => request.path.startsWith(base))).toBe(false);
  await select('one');
  expect(button('Legacy enrollment receipt')).toBeUndefined();
  await click(button('Example actor'));
  expect(button('Rotate')?.disabled).toBe(false);
  await click(button('Legacy enrollment receipt'));
  expect(document.body.textContent).toContain('synthetic-receipt');
  await click(button('Close'));
  await select('two');
  expect(document.body.textContent).not.toContain('synthetic-receipt');
  expect(document.body.textContent).toContain('Enrollment is unavailable');
  expect(api.requests.some(request => request.path.includes('installationId=two'))).toBe(false);
  expect(api.mutations()).toEqual([]);
});
