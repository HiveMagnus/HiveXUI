// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { button, click, mount, settle, stubApi, stubBrowser, type, type Mounted } from '../magnus/test-dom';
import { AgentServersPage, installCommand, linkStatusCommand } from '.';

let view: Mounted | undefined;
afterEach(async () => {
  await view?.unmount();
  view = undefined;
  vi.unstubAllGlobals();
});

it('assigns and removes a role only on the chosen Agent server', async () => {
  stubBrowser();
  const site = { id: 'agents-one', status: 'active', keyFingerprint: '0123:4567:89ab:cdef',
    origin: 'https://agents.example.com', products: ['hivemem'] };
  const when = '2026-12-10T01:00:00Z';
  const scoped = '/api/iam/installations/agents-one/roles';
  const assignment = { userId: 'fixture-user', roleId: 'fixture-role' };
  let assigned = false;
  let accessMode = 'explicit';
  const modePath = '/api/iam/installations/agents-one/access-mode';
  const api = stubApi(({ method, path }) => {
    if (path === '/api/iam/installations') return { data: [site], nextCursor: null };
    if (path === '/api/iam/roles') return { roles: [{ id: 'fixture-role', name: 'MEMORY_VIEW', label: 'Memory viewer',
      description: null, permissions: ['hivemem:read'], isSystem: false, createdAt: when, updatedAt: when }] };
    if (path.startsWith('/api/iam/users?')) return { users: [{ id: 'fixture-user', email: 'alice@example.com', username: 'alice',
      displayName: 'Alice', active: true, lastLoginAt: null, createdAt: when, roles: [] }], total: 1, page: 1, limit: 30 };
    if (path === modePath && method === 'PUT') {
      accessMode = accessMode === 'explicit' ? 'tenant-wide' : 'explicit';
      return new Response(null, { status: 204 });
    }
    if (path === scoped && method === 'GET') return { accessMode, assignments: assigned ? [assignment] : [], nextCursor: null };
    if (path === scoped && method === 'PUT') { assigned = true; return new Response(null, { status: 204 }); }
    if (path === scoped + '/fixture-user/fixture-role' && method === 'DELETE') { assigned = false; return new Response(null, { status: 204 }); }
    return undefined;
  });
  vi.stubGlobal('fetch', api.request);
  view = await mount(<AgentServersPage view="agent-servers" currentUser={{ username: 'operator', id: 'fixture',
    permissions: ['iam:clients:read', 'iam:clients:write', 'iam:roles:read', 'iam:roles:write', 'iam:users:read'] }}
    onNavigate={() => {}} onAuthExpired={() => {}} />);
  await settle();
  await click(button('Access', view.container));
  const drawer = document.querySelector('[role="dialog"]')!;
  await type(drawer.querySelector('form input'), 'alice');
  await click(button('Search users', drawer));
  await settle();
  const selects = drawer.querySelectorAll('select');
  await act(async () => {
    const user = selects[0]!;
    const role = selects[1]!;
    user.value = assignment.userId;
    user.dispatchEvent(new Event('change', { bubbles: true }));
    role.value = assignment.roleId;
    role.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await click(button('Assign role', drawer));
  await settle();
  expect(api.mutations()).toEqual([{ method: 'PUT', path: scoped, body: assignment }]);
  await click(button('Remove role', drawer));
  expect(api.mutations()).toHaveLength(1);
  await click(button('Remove role', document.querySelector('[role="alertdialog"]')!));
  expect(api.mutations()[1]).toMatchObject({ method: 'DELETE', path: scoped + '/fixture-user/fixture-role' });
  await settle();
  await click(button('Allow tenant-wide access', drawer));
  expect(api.mutations()).toHaveLength(2);
  await click(button('Change access', document.querySelector('[role="alertdialog"]')!));
  await settle();
  expect(api.mutations()[2]).toEqual({ method: 'PUT', path: modePath, body: { accessMode: 'tenant-wide' } });
  await click(button('Require explicit assignments', drawer));
  await click(button('Change access', document.querySelector('[role="alertdialog"]')!));
  await settle();
  expect(api.mutations()[3]).toEqual({ method: 'PUT', path: modePath, body: { accessMode: 'explicit' } });
});

it('confirms the fingerprint for an Agent join and links directly to its products after approval', async () => {
  stubBrowser();
  const fingerprint = '0123:4567:89ab:cdef';
  const pending = { id: 'agents-one', status: 'pending', keyFingerprint: fingerprint,
    origin: 'https://agents.example.com', products: ['hivemem', 'hiveskills'] };
  let approved = false;
  const server = stubApi(({ method, path, body }) => {
    if (method === 'GET' && path.endsWith('/installations'))
      return { data: [{ ...pending, status: approved ? 'active' : 'pending' }], nextCursor: null };
    if (method === 'POST' && path.endsWith('/agents-one/approve')) {
      expect(body).toEqual({ keyFingerprint: fingerprint });
      approved = true;
      return { ...pending, status: 'active' };
    }
    return undefined;
  });
  vi.stubGlobal('fetch', server.request);
  view = await mount(<AgentServersPage view="agent-servers" currentUser={{ username: 'operator', id: 'fixture',
    permissions: ['iam:clients:read', 'iam:clients:write', 'iam:roles:write'] }} onNavigate={() => {}} onAuthExpired={() => {}} />);
  await settle();
  expect(view.container.textContent).toContain('Waiting for approval');
  expect(view.container.textContent).not.toContain('Never synced');
  expect(view.container.querySelector('a[href*="?page=memories"]')).toBeNull();

  await click(button('Approve', view.container));
  const dialog = document.body.querySelector('[role="dialog"]')!;
  expect(button('Approve link', dialog)?.disabled).toBe(true);
  expect(dialog.innerHTML).not.toContain(fingerprint);
  expect(dialog.textContent).not.toContain('does not match');
  // Where to read it again, without showing the one this page was sent.
  expect(dialog.textContent).toContain('./hive.sh link status --config ~/.config/hive/agents-one/installation.json');
  await type(dialog.querySelector('input'), 'bbbb:bbbb:bbbb:bbbb');
  expect(dialog.textContent).toContain('does not match');
  expect(dialog.innerHTML).not.toContain(fingerprint);
  expect(button('Approve link', dialog)?.disabled).toBe(true);
  expect(server.mutations()).toHaveLength(0);
  await type(dialog.querySelector('input'), fingerprint);
  await click(button('Approve link', dialog));
  await settle();
  expect(server.mutations()).toHaveLength(1);
  expect(view.container.querySelector('a[href="https://agents.example.com/?page=memories"]')?.textContent).toBe('HiveMem');
  expect(view.container.querySelector('a[href="https://agents.example.com/?page=skills"]')?.textContent).toBe('HiveSkills');
});

it.each(['synced', 'missing', 'offline'])('keeps the Oathweave directory visible with Registry %s', async state => {
  stubBrowser();
  const stamp = new Date().toISOString();
  const site = { id: 'agents-one', status: 'active', keyFingerprint: '0123:4567:89ab:cdef',
    origin: 'https://agents.example.com', products: ['hivemem'] };
  const release = { version: '4.0.9', manifestDigest: 'f'.repeat(64) };
  const api = stubApi(({ path }) => {
    if (path === '/api/iam/installations') return { data: [site], nextCursor: null };
    if (state === 'offline') return new Response(null, { status: 503 });
    if (state === 'missing' && path === '/api/registry/v1/agent-servers') return { schema: 1, agentServers: [] };
    if (path === '/api/registry/v1/agent-servers') return { schema: 1, agentServers: [{
      ...site, release, kind: 'agents', phase: 'complete', revision: 1, linkProtocol: 1,
      lastSeenAt: stamp, joinedAt: stamp, updatedAt: stamp,
    }] };
    if (path === '/api/registry/v1/inventory') return { schema: 1, installationId: 'ops', kind: 'ops',
      release: { ...release, version: '4.0.10' }, phase: 'complete', observedAt: stamp, components: [], hosts: [] };
    return undefined;
  });
  vi.stubGlobal('fetch', api.request);
  view = await mount(<AgentServersPage view="agent-servers" currentUser={{ username: 'operator', id: 'fixture',
    permissions: ['iam:clients:read'] }} onNavigate={() => {}} onAuthExpired={() => {}} />);
  await settle();
  expect(view.container.textContent).toContain(site.id);
  expect(view.container.textContent).toContain(state === 'synced' ? 'Behind Ops' : 'Unknown');
  if (state === 'synced') expect(view.container.textContent).toContain(release.version);
  expect(view.container.textContent?.includes('hive.sh agent-servers reconcile')).toBe(state === 'missing');
});

it('says what to run after creating a join token, and never puts the token in a command', async () => {
  stubBrowser();
  const token = 'hjt_example';
  const api = stubApi(({ method, path }) => {
    if (method === 'GET' && path.endsWith('/installations')) return { data: [], nextCursor: null };
    if (method === 'POST' && path.endsWith('/join-tokens')) return { token, expiresAt: '2026-12-15T12:00:00Z' };
    return undefined;
  });
  vi.stubGlobal('fetch', api.request);
  view = await mount(<AgentServersPage view="agent-servers" currentUser={{ username: 'operator', id: 'fixture',
    permissions: ['iam:clients:read', 'iam:clients:write', 'iam:roles:write'] }} onNavigate={() => {}} onAuthExpired={() => {}} />);
  await settle();
  await click(button('Create join token', view.container));
  await settle();
  const dialog = document.body.querySelector('[role="dialog"]')!;
  expect(dialog.textContent).toContain('What to do next');
  expect(dialog.textContent).toContain('./hive.sh install --kind agents');
  expect(dialog.textContent).not.toContain(token);
});

it('names the release of this Ops server only when it is a published one', () => {
  expect(installCommand('4.0.14')).toBe('./hive.sh install --kind agents --release 4.0.14');
  expect(installCommand(null)).toBe('./hive.sh install --kind agents');
  expect(installCommand('4.0.15-rc.1; reboot')).toBe('./hive.sh install --kind agents');
  expect(linkStatusCommand('agents-one')).toContain('/agents-one/');
});
