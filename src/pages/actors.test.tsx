// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { button, click, mount, settle, stubApi, stubBrowser, type, type Mounted } from '../modules/magnus/test-dom';
import { ActorsPage } from './actors';

vi.mock('../lib/runtime', async (original) => ({
  ...await original<typeof import('../lib/runtime')>(),
  browserIdentity: () => ({}),
}));

let view: Mounted | undefined;
afterEach(async () => {
  await view?.unmount();
  vi.unstubAllGlobals();
  history.replaceState(null, '', '/');
});

it('shows linked service counts and recovers a legacy receipt through the selected Oathweave installation', async () => {
  stubBrowser();
  const base = '/api/iam/enrollments';
  const inventory = base + '?installationId=example';
  const receipt = base + '/fixture/receipt?installationId=example';
  const api = stubApi(({ path, method }) => {
    if (path === base + '/installations') return { installations: ['example'] };
    if (path === inventory) return { installationId: 'example', data: [{
      id: 'fixture', label: 'Fixture Actor', kind: 'service-account', status: 'active', sources: ['iam', 'memory'],
      identifiers: {}, capabilities: [], linkedResourceCount: 2, lastActivityAt: null,
      enrollmentStatus: 'migration-review', credentialExpiresAt: null, latestOperation: null, legacyReceiptAvailable: true,
    }] };
    if (path === receipt && method === 'GET') return { actorId: 'fixture', secrets: { memory: 'synthetic-receipt' }, receiptExpiresAt: '2030-01-01T00:00:00Z' };
    if (path === receipt && method === 'DELETE') return { ok: true };
  });
  vi.stubGlobal('fetch', api.request);
  view = await mount(<ActorsPage currentUser={{ id: 'operator', username: 'operator', permissions: ['iam:sa:read', 'iam:sa:write'] }} />);
  await settle();
  expect(api.requests.map(item => item.path)).toEqual([base + '/installations', inventory]);
  expect([...document.querySelectorAll('.stat-value')].map(item => item.textContent)).toEqual(['1', '1', '0', '1']);
  await click(button('Fixture Actor'));
  expect(button('Rotate')?.disabled).toBe(true);
  expect(button('Disable')?.disabled).toBe(true);
  expect(document.body.textContent).toContain('unknown outcome');
  await click(button('Legacy enrollment receipt'));
  expect(document.body.textContent).toContain('synthetic-receipt');
  await click(button('Close'));
  await click(button('I have saved these credentials'));
  expect(api.mutations()).toEqual([{ method: 'DELETE', path: receipt, body: null }]);
  expect(document.body.textContent).not.toContain('synthetic-receipt');
});

it.each([207, 503])('requires an explicit linked workspace and recovers a partial enrollment after HTTP %i', async status => {
  stubBrowser();
  const base = '/api/iam/enrollments';
  const query = '?installationId=one';
  const policyPath = base + query;
  const operation = base + '/fixture/operations/enroll%3Afixture';
  let created = false;
  let resumed = false;
  const receipt = () => ({
    actorId: 'fixture', operationId: 'enroll:fixture', action: 'enroll', ok: resumed, identifiers: {},
    steps: [{ service: 'hivemem', state: resumed ? 'completed' : 'unknown', status: resumed ? 200 : 503, ok: resumed }],
    secrets: { routerApiKey: 'synthetic-router', ...(resumed ? { memoryToken: 'synthetic-memory' } : {}) },
    receiptExpiresAt: null, remediation: null,
  });
  const api = stubApi(({ path, method }) => {
    if (path === base + '/installations') return { installations: ['one'] };
    if (path === policyPath && method === 'POST') {
      created = true;
      return Response.json(status === 207 ? receipt() : { message: 'Reply lost' }, { status });
    }
    if (path === policyPath) return { installationId: 'one', data: created ? [{
      id: 'fixture', label: 'Fixture agent', kind: 'service-account', status: 'active', sources: ['router'],
      identifiers: {}, capabilities: ['credential:rotate'], linkedResourceCount: 1, lastActivityAt: null,
      enrollmentStatus: resumed ? 'completed' : 'partial', credentialExpiresAt: null,
      latestOperation: { id: 'enroll:fixture', action: 'enroll', status: resumed ? 'completed' : 'partial' },
    }] : [] };
    if (path === operation + query && method === 'GET') return receipt();
    if (path === operation + '/resume' + query && method === 'POST') {
      resumed = true;
      return receipt();
    }
  });
  vi.stubGlobal('fetch', api.request);
  view = await mount(<ActorsPage serverId="one" currentUser={{ id: 'operator', username: 'operator', permissions: ['iam:sa:read', 'iam:sa:write'] }} />);
  await settle();
  const field = (name: string) => [...document.querySelectorAll('.field-label')].find(item => item.textContent === name)?.parentElement?.querySelector('input,textarea');
  for (const label of ['IAM client ID', 'Role IDs', 'Allowed IPs']) expect(field(label)).toBeUndefined();
  await type(field('Agent ID'), 'fixture');
  await type(field('Display name'), 'Fixture agent');
  const workspace = field('Workspace') as HTMLInputElement;
  expect(workspace.value).toBe('');
  expect(button('Create actor')?.disabled).toBe(true);
  await type(workspace, 'invalid name');
  expect(button('Create actor')?.disabled).toBe(true);
  await type(workspace, 'default');
  expect(button('Create actor')?.disabled).toBe(false);
  expect(document.body.textContent).toContain('explicit workspace record');
  await type(workspace, 'team-one');
  await click(button('Create actor'));
  await settle();
  expect(api.mutations()).toHaveLength(1);
  expect(api.mutations()[0]).toMatchObject({ path: policyPath, body: { workspaceId: 'team-one', roleIds: [], allowedIps: [] } });
  expect(button('Create actor')?.disabled).toBe(true);
  await click(button('Review existing actor'));
  expect(button('Rotate')?.disabled).toBe(true);
  await click(button('Recover receipt'));
  expect(document.body.textContent).toContain('synthetic-router');
  expect(api.mutations()).toHaveLength(1);
  await click(button('Resume operation'));
  expect(api.mutations().map(item => item.path)).toEqual([policyPath, operation + '/resume' + query]);
  expect(document.body.textContent).toContain('synthetic-memory');
  expect(button('Resume operation')).toBeUndefined();
});
