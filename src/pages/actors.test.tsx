// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { button, click, mount, settle, stubApi, stubBrowser, type Mounted } from '../modules/magnus/test-dom';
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
