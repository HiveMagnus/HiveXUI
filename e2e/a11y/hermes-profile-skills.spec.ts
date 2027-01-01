import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { FIXED_NOW, installMocks } from './mock-runtime';

test('operators can inspect and filter each profile without leaking the previous list', async ({ page }) => {
  await page.clock.setFixedTime(FIXED_NOW);
  await installMocks(page);
  const time = FIXED_NOW.toISOString();
  const profiles = ['default', 'research', 'offline'].map((name, index) => ({
    id: 'profile-' + index, installationId: 'instance', name, description: '', profileHome: '/srv/' + name,
    isDefault: !index, providerSummary: null, modelSummary: null, distribution: null, gatewayStatus: 'running',
    apiServerEnabled: false, apiServerHost: '', apiServerPort: null, apiServerKeyConfigured: false,
    capabilities: {}, envStatus: {}, metadata: {}, lastSyncedAt: time, createdAt: time, updatedAt: time,
  }));
  const installation = {
    id: 'instance', nodeId: 'node-1', hostname: 'node.example.com', sshPort: 22, displayName: null, installMode: 'system',
    hermesHome: '/srv/default', hermesBin: 'hermes', version: '1.0.0', status: 'running', gatewayStatus: 'running',
    dashboardHost: '127.0.0.1', dashboardPort: 9119, dashboardStatus: 'running', apiServerEnabled: false, apiServerHost: '', apiServerPort: null,
    lastDetectedAt: time, lastSyncedAt: time, metadata: {}, configuration: null, createdAt: time, updatedAt: time, profiles,
    rawStatus: {
      skills: [{ slug: 'index', enabled: true, source: 'builtin' }],
      profiles: [{ name: 'research', metadata: { skills: [{ slug: 'analyze', enabled: false }, { slug: 'review', enabled: true }] } }],
    },
  };
  await page.route('**/api/magnus/orchestra/installations', (route) => route.fulfill({ json: { success: true, data: [installation] } }));
  await page.route('**/api/magnus/orchestra/profiles', (route) => route.fulfill({ json: { success: true, data: profiles } }));
  await page.goto('/fleet/orchestra/profiles');
  const trigger = page.getByRole('button', { name: /Skills 1 enabled \/ 2 total for research/ });
  await expect(trigger).toBeVisible();
  const labels = await new AxeBuilder({ page }).include('.hermes-skills-link').withRules(['label-content-name-mismatch']).analyze();
  expect(labels.violations.map((v) => v.id)).toEqual([]);
  await trigger.click();
  const drawer = page.getByRole('dialog', { name: 'Hermes skills' });
  const select = drawer.getByRole('combobox', { name: 'Profile' });
  await expect(select).toHaveValue('profile-1');
  await expect(drawer.getByRole('row', { name: /analyze/i })).toContainText('Disabled');
  await drawer.getByRole('button', { name: 'Disabled 1' }).click();
  await expect(drawer.getByText('review')).toHaveCount(0);
  await drawer.getByRole('searchbox').fill('index');
  await expect(drawer.getByText('No skills match these filters')).toBeVisible();
  await select.selectOption({ label: 'default' });
  await expect(drawer.getByRole('searchbox')).toHaveValue('');
  await expect(drawer.getByText('index')).toBeVisible();
  await expect(drawer.getByText('analyze')).toHaveCount(0);
  const report = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(report.violations.filter((v) => ['serious', 'critical'].includes(v.impact ?? '')).map((v) => v.id)).toEqual([]);
  await select.selectOption({ label: 'offline' });
  await expect(drawer.getByText('Skills not reported')).toBeVisible();
  await expect(drawer.getByText('index')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});
