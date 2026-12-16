// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { MemoryProfile } from '@contracts/hivemem.generated';
import { engineeringProject } from '../../../demo/engineering';
import { button, click, dialog, mount, settle, stubBrowser, type Mounted } from '../magnus/test-dom';
import { EngineeringMemory } from './index';

const profile: MemoryProfile = {
  agent_id: 'owner',
  display_name: 'Operator',
  role: 'agent',
  scopes: ['engineering:read'],
  workspace_ids: null,
};
const now = Date.now();
const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@lib/memory-api', () => ({ memoryRequest: request }));
let view: Mounted;
let data = engineeringProject(now);
let post: (body: Record<string, unknown>) => unknown;
function acknowledgment() {
  const { choices: _, ...project } = data;
  return { ...project, facts: [], tasks: [], lessons: [] };
}
async function open(p = profile) {
  view = await mount(<EngineeringMemory profile={p} />);
  await settle();
}
async function choose(select: HTMLSelectElement | undefined, value: string) {
  await act(async () => {
    select!.value = value;
    select!.dispatchEvent(new Event('change', { bubbles: true }));
  });
}
beforeEach(() => {
  stubBrowser();
  data = engineeringProject(now);
  data.permissions = ['read', 'review', 'admin', 'write'];
  data.choices = ['canonical-order', 'archive-policy'];
  data.lessons[0]!.status = 'pending';
  post = () => ({ ...acknowledgment(), sequence: 13 });
  request.mockImplementation(async (path: string, _method: string, payload: Record<string, unknown>) => {
    if (path === '/engineering/projects')
      return { projects: [{ project: 'archive-codec', workspace_id: 'ws-alpha', expires: data.expires }] };
    if (path === '/engineering/read') return data;
    if (path === '/engineering/write') return post(payload);
    throw new Error('unexpected endpoint');
  });
});
afterEach(async () => {
  await view?.unmount();
  vi.clearAllMocks();
});
it('does not infer a project grant from broad admin or memory scopes', async () => {
  await open({ ...profile, role: 'admin', scopes: ['admin:all', '*', 'memories:read'] });
  expect(request).not.toHaveBeenCalled();
  expect(view.container.textContent).toContain('Engineering access required');
});
it('restricts a reader to inspection even with an admin profile', async () => {
  data.permissions = ['read'];
  await open({ ...profile, role: 'admin' });
  expect(button('Approve lesson')).toBeUndefined();
  expect(button('Erase lesson')).toBeUndefined();
  expect(button('Save correction')).toBeUndefined();
  await click(button(/verify archive encoding/));
  expect(button('Forget task')).toBeUndefined();
  expect(view.container.textContent).toContain('node cli.mjs resume --task codec-tests');
  expect(view.container.textContent).toContain('run round trip tests');
  expect(request.mock.calls).toEqual([
    ['/engineering/projects'],
    [
      '/engineering/read',
      'POST',
      { view: 'inspect', project: data.project, workspace_id: data.workspace_id, destination: 'local' },
    ],
  ]);
});
it('binds approval to the viewed repository, revision, and version and re-reads after success', async () => {
  let sent: Record<string, unknown> | undefined;
  post = (payload) => {
    sent = payload;
    data = { ...data, sequence: 13, lessons: data.lessons.map((x) => ({ ...x, status: 'approved' })) };
    return acknowledgment();
  };
  await open();
  await click(button('Approve lesson'));
  await click(button('Cancel', dialog()!));
  expect(sent).toBeUndefined();
  await click(button('Approve lesson'));
  await click(button('Approve lesson', dialog()!));
  await settle();
  expect(sent).toEqual({
    workspace_id: 'ws-alpha',
    project: 'archive-codec',
    destination: 'local',
    repository: '3'.repeat(64),
    action: 'approve',
    id: 'archive-order',
    version: '5'.repeat(64),
    expected: 12,
    operation: expect.stringMatching(/^[0-9a-f-]{36}$/),
  });
  expect(view.container.textContent).toContain('Saved. Showing project revision 13');
  expect(button('Approve lesson')).toBeUndefined();
  expect(request.mock.calls.filter(([path]) => path === '/engineering/read')).toHaveLength(2);
});
it('creates a pending replacement while preserving the approved lesson', async () => {
  data.lessons[0]!.status = 'approved';
  await open();
  await click(button(/inconsistent order/));
  const selects = view.container.querySelectorAll('select');
  await choose(selects[1], 'archive-policy');
  await choose(selects[2], 'canonical-order');
  await click(button('Submit correction'));
  expect(dialog()!.textContent).toContain('after owner review');
  await click(button('Submit correction', dialog()!));
  expect(request).toHaveBeenCalledWith(
    '/engineering/write',
    'POST',
    expect.objectContaining({
      action: 'propose',
      id: 'archive-policy',
      expected: 12,
      lesson: expect.objectContaining({ fix: 'canonical-order', supersedes: 'archive-order' }),
    }),
  );
});
it('suppresses stale approvals and cannot silently replace regression proof', async () => {
  data.lessons[0]!.lesson.kind = 'repair';
  data.revision = 'a'.repeat(40);
  await open();
  expect(view.container.textContent).toContain('Stale evidence');
  expect(button('Approve lesson')?.disabled).toBe(true);
  expect(button('Save correction')).toBeUndefined();
  expect(button('Reject lesson')).toBeDefined();
});
it('discards the page data if the server responds for a different project', async () => {
  data.project = 'other';
  await open();
  expect(view.container.textContent).not.toContain('inconsistent order');
  expect(view.container.textContent).toContain('unavailable');
});
it('rejects a malformed project before rendering identifiers from it', async () => {
  data.lessons[0]!.version = 'bogus';
  await open();
  expect(view.container.textContent).not.toContain('inconsistent order');
  expect(view.container.textContent).toContain('unavailable');
});
it('does not trust a successful-looking response for a different repository', async () => {
  post = () => ({ ...acknowledgment(), sequence: 13, repository: 'd'.repeat(64) });
  await open();
  await click(button('Reject lesson'));
  await click(button('Reject lesson', dialog()!));
  expect(view.container.textContent).toContain('Save unconfirmed');
  expect(view.container.textContent).not.toContain('inconsistent order');
});
it('drops the reviewed data on interrupted and conflicting writes', async () => {
  const { HiveApiError } = await import('@lib/api-error');
  post = () => {
    throw new HiveApiError(409, 'changed');
  };
  await open();
  await click(button('Approve lesson'));
  await click(button('Approve lesson', dialog()!));
  expect(view.container.textContent).toContain('revision changed');
  expect(view.container.textContent).not.toContain('inconsistent order');
  await click(button('Refresh evidence'));
  post = () => {
    throw new Error('disconnected');
  };
  await click(button('Reject lesson'));
  await click(button('Reject lesson', dialog()!));
  expect(view.container.textContent).toContain('Save unconfirmed');
  expect(view.container.textContent).not.toContain('inconsistent order');
});
it('clears project content when permission is withdrawn', async () => {
  const { HiveApiError } = await import('@lib/api-error');
  await open();
  request.mockRejectedValueOnce(new HiveApiError(403, 'denied'));
  await click(button('Refresh evidence'));
  expect(view.container.textContent).toContain('denied');
  expect(view.container.textContent).not.toContain('inconsistent order');
});
it('refuses to inspect an expired project', async () => {
  data.expires = now - 1;
  await open();
  expect(view.container.textContent).toContain('expired');
  expect(request).toHaveBeenCalledTimes(1);
});

it('treats an absent engineering API as an optional feature and never tries ordinary memory', async () => {
  const { HiveApiError } = await import('@lib/api-error');
  request.mockRejectedValueOnce(new HiveApiError(404, 'missing'));
  await open();
  expect(view.container.textContent).toContain('Engineering memory unavailable');
  expect(view.container.textContent).toContain('optional');
  expect(request.mock.calls).toEqual([['/engineering/projects']]);
  await click(button('Refresh projects'));
  await settle();
  expect(view.container.textContent).toContain('inconsistent order');
});

it.each([
  ['non-advancing revision', () => ({ sequence: 12 })],
  ['skipped revision', () => ({ sequence: 14 })],
  ['non-advancing replay', () => ({ sequence: 12, outcome: 'replay' })],
  ['facts', () => ({ facts: data.facts })],
  ['lessons', () => ({ lessons: data.lessons })],
  ['tasks', () => ({ tasks: data.tasks })],
  ['project choices', () => ({ choices: data.choices })],
] as const)('rejects a write receipt with %s', async (_, invalid) => {
  post = () => ({ ...acknowledgment(), sequence: 13, ...invalid() });
  await open();
  await click(button('Approve lesson'));
  await click(button('Approve lesson', dialog()!));
  await settle();
  expect(view.container.textContent).toContain('Save unconfirmed');
  expect(view.container.textContent).not.toContain('inconsistent order');
  expect(request.mock.calls.filter(([path]) => path === '/engineering/read')).toHaveLength(1);
});

it('accepts a replay at a later revision only after confirming the refreshed state', async () => {
  post = () => {
    data = { ...data, sequence: 15, lessons: [] };
    return { ...acknowledgment(), outcome: 'replay' };
  };
  await open();
  await click(button('Reject lesson'));
  await click(button('Reject lesson', dialog()!));
  await settle();
  expect(view.container.textContent).toContain('Saved. Showing project revision 15');
  expect(request.mock.calls.filter(([path]) => path === '/engineering/read')).toHaveLength(2);
});
