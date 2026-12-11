// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { button, click, mount, settle, stubApi, stubBrowser, type, type Mounted } from '../magnus/test-dom';
import { AgentServersPage } from '.';

let view: Mounted | undefined;
afterEach(async () => {
  await view?.unmount();
  view = undefined;
  vi.unstubAllGlobals();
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
  expect(view.container.textContent).toContain('pending');
  expect(view.container.querySelector('a[href*="?page=memories"]')).toBeNull();

  await click(button('Approve', view.container));
  const dialog = document.body.querySelector('[role="dialog"]')!;
  expect(button('Approve link', dialog)?.disabled).toBe(true);
  await type(dialog.querySelector('input'), 'bbbb:bbbb:bbbb:bbbb');
  expect(button('Approve link', dialog)?.disabled).toBe(true);
  expect(server.mutations()).toHaveLength(0);
  await type(dialog.querySelector('input'), fingerprint);
  await click(button('Approve link', dialog));
  await settle();
  expect(server.mutations()).toHaveLength(1);
  expect(view.container.querySelector('a[href="https://agents.example.com/?page=memories"]')?.textContent).toBe('HiveMem');
  expect(view.container.querySelector('a[href="https://agents.example.com/?page=skills"]')?.textContent).toBe('HiveSkills');
});
