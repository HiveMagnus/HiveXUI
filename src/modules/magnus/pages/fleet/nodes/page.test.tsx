// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clearAccess, configureEndpoint } from '../../../../../lib/transport';
import { sessionStore } from '../../../session-store';
import { button, click, mount, settle, stubApi, stubBrowser } from '../../../test-dom';
import NodesPage from './page';

const basePosture = {
  supported: true, platform: 'ubuntu', automaticUpdates: 'partial',
  unattendedUpgradesInstalled: true, periodicUpdateListsEnabled: true, periodicUnattendedUpgradeEnabled: true,
  fullUpgradePolicyEnabled: false, timers: [], rebootRequired: true, rebootRequiredPackages: [],
};
const enabledPosture = { ...basePosture, automaticUpdates: 'enabled', fullUpgradePolicyEnabled: true };
const node = (id: string, systemUpdates: typeof basePosture | null, nodeStatus = 'ONLINE') => ({
  id, name: id, hostname: `${id}.example.com`, nodeStatus, lastHeartbeatAt: null, observedAt: null, systemUpdates,
});
const summaryPath = '/nodes/system-updates/summary';
const enablePath = '/nodes/target/system-updates/enable';
const enableLabel = 'Enable auto-updates on target';
const affected = () => document.querySelector('[aria-label="Nodes that need automatic updates"]')!;

async function load(role: string, respond?: () => unknown, enrollmentRequired = false) {
  let posture = basePosture;
  const stub = stubApi(({ method, path }) => {
    if (path === '/console/session') return { success: true, data: { userId: 'alice', role, capabilities: { hermes: false, terminal: false, agentVersion: '1.1.1', magnusVersion: '1.1.1', securityConsoleUrl: null } } };
    if (path.startsWith('/nodes?')) return { success: true, data: [], meta: { total: 0, page: 1, pageSize: 100, hasMore: false } };
    if (path === summaryPath) {
      const nodes = [
        { ...node('target', posture), systemUpdateEnrollmentRequired: enrollmentRequired },
        { ...node('offline', { ...basePosture, automaticUpdates: 'disabled' }, 'OFFLINE'),
          runtime: { node: '24.22.3', zstd: '1.5.7', freshness: 'stale', findings: [
            { component: 'zstd', advisory: 'CVE-2026-124851', severity: 'high', remediation: 'Restart the agent.' },
          ] } },
        { ...node('current', enabledPosture),
          runtime: { node: '24.24.0', zstd: '1.6.0', freshness: 'current', findings: [] } },
        node('unsupported', { ...basePosture, supported: false, automaticUpdates: 'unsupported' }),
        node('unreported', null),
      ];
      const enabled = nodes.filter(({ systemUpdates }) => systemUpdates?.automaticUpdates === 'enabled').length;
      return { success: true, data: { nodes, total: 5, reporting: 4, enabled, actionNeeded: 3 - enabled, rebootRequired: 4 } };
    }
    if (method === 'POST' && path === enablePath) return respond?.() ?? { success: true, data: enabledPosture };
    return undefined;
  });
  vi.stubGlobal('fetch', stub.request);
  await sessionStore.load();
  const mounted = await mount(<NodesPage />);
  await settle();
  return { stub, mounted, reportEnabled: () => { posture = enabledPosture; } };
}

beforeEach(() => {
  stubBrowser();
  configureEndpoint('magnus', '/api/magnus');
  sessionStore.reset();
});
afterEach(() => {
  clearAccess();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

it('enables only the selected online node with one click and reconciles with the fleet report', async () => {
  const { stub, mounted, reportEnabled } = await load('OPERATOR');
  expect(affected().querySelectorAll('button')).toHaveLength(1);
  expect(affected().textContent).toContain('Offline');
  expect(stub.mutations()).toEqual([]);

  const enable = button(enableLabel, affected());
  expect(enable?.textContent).toBe('Enable');
  await click(enable);
  expect(stub.mutations()).toEqual([{ method: 'POST', path: enablePath, body: null }]);
  expect(stub.of(summaryPath).length).toBeGreaterThan(1);
  expect(affected().textContent).toContain('Waiting for the next health report');
  expect(button(enableLabel, affected())).toBeUndefined();

  reportEnabled();
  await click(button('Refresh'));
  expect(mounted.container.textContent).toContain('2 / 4 enabled');
  expect(affected().textContent).not.toContain('target');
  await mounted.unmount();
});

it('explains the enrollment prerequisite without offering a mutation', async () => {
  const { stub, mounted } = await load('ADMIN', undefined, true);
  expect(affected().textContent).toContain('full Magnus node enrollment');
  expect(button(enableLabel, affected())).toBeUndefined();
  expect(stub.mutations()).toEqual([]);
  await mounted.unmount();
});

it('shows affected nodes to viewers without an enable action', async () => {
  const { stub, mounted } = await load('VIEWER');
  expect(affected().textContent).toContain('target');
  expect(affected().querySelectorAll('button')).toHaveLength(0);
  expect(stub.mutations()).toEqual([]);
  await mounted.unmount();
});

it('keeps the action available and shows the API refusal', async () => {
  const { stub, mounted } = await load('ADMIN', () => Response.json({
    success: false, error: { code: 'NODE_UPDATE_POLICY_FAILED', message: 'Upgrade the node agent to enable automatic updates from Magnus.' },
  }, { status: 502 }));
  await click(button(enableLabel, affected()));
  expect(affected().querySelector('[role="alert"]')?.textContent).toContain('Upgrade the node agent');
  expect(button(enableLabel, affected())?.disabled).toBe(false);
  expect(stub.mutations()).toHaveLength(1);
  await mounted.unmount();
});

it('shows runtime matches to viewers alongside current and legacy agents without mutations', async () => {
  const { stub, mounted } = await load('VIEWER');
  const panel = mounted.container.querySelector('[aria-label="Agent runtime security"]')!;
  expect(panel.querySelector('summary')?.textContent).toContain('1 with advisory matches');
  expect(panel.querySelector('summary')?.textContent).toContain('1 / 5 current reports');
  expect(panel.querySelector('li')?.textContent).toContain('offline');
  for (const text of ['CVE-2026-124851', 'HIGH', 'Restart the agent.', '1.5.7', '24.24.0', '1.6.0', 'unknown', 'stale']) {
    expect(panel.textContent).toContain(text);
  }
  expect(stub.mutations()).toEqual([]);
  await mounted.unmount();
});
