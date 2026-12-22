// The real browser bundle with synthetic identity, HTTP and gateway responses. No node is contacted.
import { expect, test, type Page } from '@playwright/test';
import { CREDENTIAL_NODES, FIXED_NOW, installMocks, MAGNUS_SESSION_V3 } from './mock-runtime';

type Role = 'ADMIN' | 'OPERATOR' | 'VIEWER';
const node = CREDENTIAL_NODES[0]!;
const at = FIXED_NOW.toISOString();
const ok = (data: unknown) => ({ success: true, data });
const reads = new Map<string, unknown>([
  ['/stats/overview', ok({
    nodes: { total: 1, online: 1, offline: 0, degraded: 0, provisioning: 0 },
    commands: { total: 0, running: 0, pending: 0 }, cron: { total: 0, active: 0 },
    health: { avgCpuPercent: 14, avgMemoryPercent: 31, reportingNodes: 1 },
    codex: { status: 'ready', generatedAt: at, refreshedAt: at, ageMs: 0, scanIntervalMs: 60_000, scanInProgress: false,
      managedNodes: 0, installations: 0, authenticatedWithChatgptOauth: 0, updatesAvailable: 0, needsLogin: 0, currentRelease: null, nodes: [] },
    recentCommands: [], recentAudit: [],
  })],
  ['/assistant/insights', ok({ insights: [], generatedAt: at })],
  ['/assistant/insights/pins', ok({ pins: [] })],
  ['/nodes', { ...ok([node]), meta: { total: 1, page: 1, pageSize: 100, hasMore: false } }],
  ['/nodes/node-1', ok(node)],
  ['/nodes/node-1/health/history', ok([])],
  ['/nodes/node-1/health/timeseries', ok({ timestamps: [at], values: [15], min: 15, max: 15, avg: 15 })],
  ['/system/updates', ok({
    server: { current: '5.0.0', latest: null, latestMajor: null, updateAvailable: false, breaking: false, releases: [], newRequiredEnv: [], attention: [] },
    agents: { expected: '5.0.0', behind: [], ahead: [], unknown: [], upgradesEnabled: false },
  })],
  ['/roles', ok([])],
  ['/roles/applications/list', ok([])],
  ['/anomalies/event/alert-1/correlation', ok({
    anomaly: { id: 'alert-1', nodeId: node.id, metric: 'cpu', value: 89, zScore: 3, severity: 'warning', createdAt: at, resolved: false },
    group: { anomalies: [], relatedCommands: [] },
    analysis: { blastRadius: 'single-node', suspectedTriggers: [], recommendedActions: [], summary: 'Fixture CPU pressure' },
  })],
  ['/assistant/conversations', ok({ conversations: [] })],
  ['/remediation/rules', { data: [] }],
  ['/remediation/executions', { data: { executions: [], total: 0 } }],
  ['/webhooks/hook-1', ok({ endpoint: { id: 'hook-1', name: 'Fixture alerts', url: 'https://alerts.example.com', type: 'generic',
    secretConfigured: true, events: '[]', headersConfigured: false, active: false, retries: 1, timeoutMs: 5000,
    createdBy: null, createdAt: at, updatedAt: at } })],
  ['/webhooks/hook-1/deliveries', ok({ deliveries: [], total: 0 })],
]);

async function fleet(page: Page, role: Role, terminal = false) {
  const writes: string[] = [];
  const errors: string[] = [];
  const missing: string[] = [];
  page.on('pageerror', error => errors.push(error.name));
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/api/magnus/') && request.method() !== 'GET') writes.push(path.slice('/api/magnus'.length));
  });
  await page.clock.setFixedTime(FIXED_NOW);
  await installMocks(page, missing);
  await page.route(/\/api\/magnus\//, route => {
    const path = new URL(route.request().url()).pathname.slice('/api/magnus'.length);
    if (route.request().method() !== 'GET') return route.fallback();
    if (path === '/console/session') return route.fulfill({ json: ok({ userId: 'fixture-user', role,
      capabilities: { ...MAGNUS_SESSION_V3.capabilities, hermes: false, terminal, magnusVersion: '5.0.0', agentVersion: '5.0.0' } }) });
    if (path === '/events/stream') return route.fulfill({ contentType: 'text/event-stream',
      body: 'event: health\ndata: {"type":"health.alert","metric":"cpu","value":89,"threshold":80,"nodeName":"node-1"}\n\n' });
    // Telemetry not yet collected on this node.
    if (['/nodes/node-1/health', '/nodes/node-1/gpu', '/health/node-1/forecast'].includes(path))
      return route.fulfill({ status: 404, json: { success: false, error: 'NOT_FOUND' } });
    return reads.has(path) ? route.fulfill({ json: reads.get(path) }) : route.fallback();
  });
  return (expected: string[] = []) => {
    expect(errors).toEqual([]);
    expect(writes).toEqual(expected);
    expect(missing.filter(line => line.includes('/api/magnus/'))).toEqual([]);
  };
}

test('a signed-out Fleet bookmark opens suite sign-in before any Magnus request', async ({ page }) => {
  const calls: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/api/magnus/')) calls.push(path);
  });
  await installMocks(page, [], { signedOut: true });
  await page.goto('/fleet/nodes/node-1');
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in with a passkey' })).toBeVisible();
  expect(calls).toEqual([]);
});

for (const role of ['ADMIN', 'OPERATOR', 'VIEWER'] as const) {
  test(`${role} follows inventory links, sees only permitted actions, and has no terminal without a gateway`, async ({ page }) => {
    const verify = await fleet(page, role);
    await page.goto('/fleet');
    await expect(page.getByText('No commands dispatched yet')).toBeVisible();
    for (const path of ['commands', 'cron', 'files']) {
      const links = page.locator(`a[href="/fleet/${path}"]`);
      if (role === 'VIEWER') await expect(links).toHaveCount(0);
      else await expect(links.first()).toBeVisible();
    }
    await page.getByRole('link', { name: 'Manage nodes', exact: true }).click();
    await expect(page).toHaveURL(/\/fleet\/nodes$/);
    await page.getByRole('link', { name: node.name, exact: true }).click();
    await expect(page).toHaveURL(/\/fleet\/nodes\/node-1$/);
    await expect(page.getByText('Node information', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Terminal', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(role === 'VIEWER' ? 0 : 1);
    await page.goto('/fleet/roles');
    await expect(page.getByText('No roles yet', { exact: true })).toBeVisible();
    const create = page.getByRole('button', { name: 'New role' });
    if (role === 'VIEWER') await expect(create).toHaveCount(0);
    else await expect(create.first()).toBeVisible();
    verify();
  });
}

for (const role of ['VIEWER', 'OPERATOR'] as const) {
  test(`${role} cannot bypass role checks through legacy bookmarks`, async ({ page }) => {
    const verify = await fleet(page, role);
    const calls: string[] = [];
    page.on('request', request => {
      const path = new URL(request.url()).pathname;
      if (/^\/api\/magnus\/(commands|cron|files|webhooks|ardent|codex|nodes)(\/|$)/.test(path)) calls.push(path);
    });
    const paths = ['ardent', 'ardent/installations', 'ardent/profiles', 'ardent/profiles/agent-1',
      'codex', 'codex/installations', 'webhooks', 'webhooks/new', 'webhooks/hook-1'];
    if (role === 'VIEWER') paths.push('commands', 'files', 'cron');
    for (const path of paths) {
      await page.goto('/fleet/' + path);
      await expect(page.getByText('Not available for your role', { exact: true })).toBeVisible();
      await expect(page.getByLabel('Command', { exact: true })).toHaveCount(0);
    }
    await page.goto('/fleet/orchestra');
    await expect(page.getByText('Hermes is not enabled', { exact: true })).toBeVisible();
    expect(calls).toEqual([]);
    verify();
  });
}

test('a viewer reads a populated anomaly, a log entry and a streamed alert', async ({ page }) => {
  const verify = await fleet(page, 'VIEWER');
  await page.route(/\/api\/magnus\/logs\/query$/, route => route.fulfill({ json: ok({ total: 1, hasMore: false,
    logs: [{ id: 'line-1', nodeId: node.id, level: 'info', source: 'fixture', metadata: '{}', message: 'Synthetic task completed', timestamp: at }] }) }));
  await page.goto('/fleet/anomalies/alert-1');
  await expect(page.getByText('Fixture CPU pressure')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to anomalies' })).toHaveAttribute('href', '/fleet/anomalies');
  await page.goto('/fleet/logs');
  await page.getByPlaceholder('Search log messages…').fill('Synthetic');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.getByText('Synthetic task completed')).toBeVisible();
  await expect(page.getByText('Alert: cpu on node-1', { exact: true }).first()).toBeVisible({ timeout: 15_000 });
  verify(['/logs/query']);
});

test('an administrator can inspect an existing webhook without testing or changing it', async ({ page }) => {
  const verify = await fleet(page, 'ADMIN');
  await page.goto('/fleet/webhooks/hook-1');
  await expect(page.getByRole('heading', { name: 'Fixture alerts' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Back to webhooks' })).toHaveAttribute('href', '/fleet/webhooks');
  verify();
});

for (const status of ['COMPLETED', 'FAILED'] as const) {
  test(`one approved synthetic diagnostic reaches ${status} without replay`, async ({ page }) => {
    const verify = await fleet(page, 'ADMIN');
    const command = '/usr/bin/uptime';
    const preview = { command, timeoutSeconds: 60, args: [], nodeIds: [node.id] };
    const attempts: boolean[] = [];
    const keys = new Set<string>();
    await page.route(/\/api\/magnus\/commands$/, route => {
      const request = route.request();
      const body = request.postDataJSON();
      expect(body).toMatchObject(preview);
      expect(body.idempotencyKey).toBeTruthy();
      expect(request.headers()['x-idempotency-key']).toBe(body.idempotencyKey);
      keys.add(body.idempotencyKey);
      attempts.push(body.dryRun === true);
      return body.dryRun
        ? route.fulfill({ json: ok({ ...preview, dryRun: true, riskLevel: 'low', targets: [{ ...node, stale: false, allowed: true }] }) })
        : route.fulfill({ status: 201, json: ok({ commands: [{ id: 'job-1', nodeId: node.id, status: 'QUEUED' }] }) });
    });
    const success = status === 'COMPLETED';
    await page.route(/\/api\/magnus\/commands\/job-1$/, route => route.fulfill({ json: ok({
      id: 'job-1', nodeId: node.id, status, command, args: '[]', workingDirectory: null, timeoutSeconds: 60, riskLevel: 'low',
      idempotencyKey: 'fixture', correlationId: null, createdBy: 'fixture-user', approvedBy: null, executionDeadline: null,
      coordinationJson: null, createdAt: at, startedAt: at, completedAt: at,
      result: { id: 'result-1', commandId: 'job-1', exitCode: success ? 0 : 1, stdout: success ? 'Fixture uptime result' : '',
        stderr: success ? '' : 'Fixture agent refused', durationMs: 10, truncated: false },
    }) }));
    await page.goto('/fleet/commands');
    await page.getByRole('checkbox', { name: /node-1/ }).check();
    await page.getByLabel('Command', { exact: true }).fill(command);
    await page.getByRole('button', { name: 'Dry run', exact: true }).click();
    await expect(page.getByText('Dry run preview', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: /Execute on 1 node/ }).click();
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toContainText(command);
    await expect(confirm).toContainText('Timeout: 60 seconds');
    expect(attempts).toEqual([true]);
    await confirm.getByRole('button', { name: /Execute on 1 node/ }).click();
    await expect(page.getByText(status, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'View result' }).click();
    await expect(page.getByText(success ? /Fixture uptime result/ : /Fixture agent refused/)).toBeVisible();
    expect(attempts).toEqual([true, false]);
    expect(keys.size).toBe(2);
    verify(['/commands', '/commands']);
  });
}

for (const refusal of [null, 'FORBIDDEN', 'HOST_KEY_CHANGED'] as const) {
  test(`gateway ${refusal ?? 'opens, streams and closes'} without replay`, async ({ page }) => {
    const verify = await fleet(page, 'ADMIN', true);
    const sessionId = 'fixture-session';
    const requests: string[] = [];
    // A finite synthetic stream ends immediately. Hold the subsequent status check
    // until the browser closes the terminal, as if the shell were still live.
    let markClosed!: () => void;
    const closed = new Promise<void>(resolve => { markClosed = resolve; });
    await page.route(/\/api\/magnus\/terminal\//, async route => {
      const request = route.request();
      const url = new URL(request.url());
      const verb = url.pathname.split('/').at(-1)!;
      requests.push(verb);
      expect(Boolean(request.headers().authorization?.startsWith('Bearer '))).toBe(true);
      expect(request.headers().cookie).toBeUndefined();
      if (verb === 'open') {
        expect(request.postDataJSON()).toMatchObject({ nodeId: node.id, cols: expect.any(Number), rows: expect.any(Number) });
        if (refusal) return route.fulfill({ status: 403, json: { error: refusal, message: 'Synthetic gateway refusal' } });
        return route.fulfill({ json: { sessionId, nodeId: node.id, openedAt: at, expiresAt: new Date(FIXED_NOW.valueOf() + 600_000).toISOString(),
          idleTimeoutSeconds: 60, maxLifetimeSeconds: 600 } });
      }
      if (verb === 'stream' || verb === 'status') {
        expect([...url.searchParams]).toEqual([['sessionId', sessionId]]);
        if (verb === 'stream') return route.fulfill({ contentType: 'application/octet-stream', body: 'Fixture terminal ready\r\n' });
        await closed;
        return route.fulfill({ json: { state: 'ended', reason: 'client-closed' } });
      }
      expect(['resize', 'close']).toContain(verb);
      expect(request.postDataJSON()).toMatchObject({ sessionId });
      if (verb === 'close') markClosed();
      return route.fulfill({ json: { ok: true } });
    });
    await page.goto('/fleet/nodes/node-1');
    await page.getByRole('button', { name: 'Terminal', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Terminal on node-1' });
    try {
      if (refusal) {
        await expect(dialog.getByRole('alert')).toContainText(refusal === 'FORBIDDEN' ? 'Not permitted' : 'Host key changed');
        await expect(dialog.getByRole('button', { name: 'Open terminal again' })).toHaveCount(0);
      } else {
        await expect(dialog.getByRole('status')).toContainText('Connected');
        await expect(dialog.getByTestId('terminal-host')).toContainText('Fixture terminal ready');
        await expect.poll(() => requests.includes('status')).toBe(true);
      }
      await dialog.getByRole('button', { name: 'Close terminal' }).click();
      await expect(dialog).toHaveCount(0);
      if (!refusal) await expect.poll(() => requests.includes('close')).toBe(true);
      expect(requests.filter(verb => verb !== 'resize')).toEqual(refusal ? ['open'] : ['open', 'stream', 'status', 'close']);
      verify(requests.filter(verb => verb !== 'stream' && verb !== 'status').map(verb => '/terminal/' + verb));
    } finally {
      markClosed();
    }
  });
}
