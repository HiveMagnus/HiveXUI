import { expect, test } from '@playwright/test';
import { installMocks } from './mock-runtime';

test('a release and an older agent can be reviewed without starting an upgrade', async ({ page }) => {
  await installMocks(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('**/api/magnus/system/updates', route => route.fulfill({ json: { success: true, data: {
    server: { current: '4.7.0', latest: '4.7.1', latestMajor: '5.0.0', updateAvailable: true, breaking: false,
      releases: [{ version: '4.7.1', summary: 'Maintenance release' }], newRequiredEnv: [{ name: 'EXAMPLE_SETTING', component: 'server' }],
      attention: [{ name: 'slow_step', impact: 'slow' }], command: 'untrusted shell text' },
    agents: { expected: '4.7.0', behind: [{ nodeId: 'node-1', name: 'Worker', version: '4.6.0' }], ahead: [], unknown: [], upgradesEnabled: true },
  } } }));
  await page.goto('/fleet');
  await expect(page.getByText(/Magnus 4.7.1 available/)).toBeVisible();
  await expect(page.getByText(/Major release 5.0.0/)).toBeVisible();
  await expect(page.getByText(/EXAMPLE_SETTING/)).toBeVisible();
  await expect(page.getByText(/slow_step/)).toBeVisible();
  await expect(page.getByText(/untrusted shell/)).toHaveCount(0);
  await page.getByText(/Expected agent 4.7.0/).click();
  await expect(page.getByRole('link', { name: 'Worker', exact: true })).toHaveAttribute('href', '/fleet/nodes/node-1');
  await expect(page.getByRole('link', { name: 'Review agent upgrades' })).toHaveAttribute('href', '/fleet/nodes?upgrade=agents');
  await page.getByRole('button', { name: 'Dismiss version notice' }).click();
  await expect(page.getByText(/Magnus 4.7.1 available/)).toHaveCount(0);
});
