import { expect, test } from '@playwright/test';
import { installMocks } from './mock-runtime';

// Magnus > Fleet overview > Recent commands: a long command is cut short with an ellipsis and
// never runs under the status badge, at desktop, tablet and phone widths.
const COMMANDS = [
  'systemctl status nginx --no-pager --full --lines=200',
  'apt list --upgradable 2>/dev/null | grep -v "^Listing" | sort',
  'uptime',
];
const NOW = '2026-12-11T12:00:00.000Z';
type Box = { x: number; y: number; width: number; height: number };
const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const overview = {
  success: true,
  data: {
    nodes: { total: 3, online: 3, offline: 0, degraded: 0, provisioning: 0 },
    commands: { total: 3, running: 1, pending: 0 },
    cron: { total: 0, active: 0 },
    health: { avgCpuPercent: 12, avgMemoryPercent: 40, reportingNodes: 3 },
    codex: {
      status: 'ready', generatedAt: NOW, refreshedAt: NOW, ageMs: 0, scanIntervalMs: 60_000, scanInProgress: false,
      managedNodes: 0, installations: 0, authenticatedWithChatgptOauth: 0, updatesAvailable: 0, needsLogin: 0,
      currentRelease: null, nodes: [],
    },
    recentCommands: COMMANDS.map((command, index) => ({
      id: `cmd-${index}`, command, status: index === 0 ? 'RUNNING' : 'COMPLETED', createdAt: NOW,
      node: { name: index === 1 ? 'build-runner-with-a-very-long-hostname-01.example.internal' : `node-${index + 1}` },
    })),
    recentAudit: [],
  },
};

for (const viewport of [{ width: 1440, height: 900 }, { width: 1024, height: 768 }, { width: 390, height: 844 }]) {
  test(`recent commands keep long commands clear of the status badge at ${viewport.width}px`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await installMocks(page);
    await page.route(/\/api\/magnus\/stats\/overview$/, (route) => route.fulfill({ json: overview }));
    await page.goto('/fleet');
    // Only Recent commands rows show the command as code; the live stream lists the same commands as text.
    const rows = page.locator('li').filter({ has: page.locator('code') });
    await expect(rows).toHaveCount(COMMANDS.length);
    for (const [index, command] of COMMANDS.entries()) {
      const row = rows.nth(index);
      const code = row.locator('code');
      await expect(code).toHaveText(command);
      await expect(code).toHaveAttribute('title', command);
      const badge = row.getByText(index === 0 ? 'RUNNING' : 'COMPLETED', { exact: true });
      const node = row.getByText(/^on /);
      const [codeBox, nodeBox, badgeBox, rowBox] = await Promise.all([code.boundingBox(), node.boundingBox(), badge.boundingBox(), row.boundingBox()]);
      // The command and the node name are cut short inside their own boxes (overflow hidden), so
      // their boxes are what shows. Neither touches the badge, which moves below them when the
      // row is too narrow, and everything stays inside the row.
      expect(overlaps(codeBox!, badgeBox!), `command ${index} overlaps its badge`).toBe(false);
      expect(overlaps(nodeBox!, badgeBox!), `node ${index} overlaps its badge`).toBe(false);
      for (const box of [codeBox!, nodeBox!, badgeBox!]) {
        expect(box.x).toBeGreaterThanOrEqual(rowBox!.x);
        expect(box.x + box.width).toBeLessThanOrEqual(rowBox!.x + rowBox!.width);
      }
      // A long node name gives way first, so the command keeps room to show.
      expect(codeBox!.width).toBeGreaterThan(40);
    }
    // The long commands are cut short, not wrapped or spilled.
    const clipped = await rows.first().locator('code').evaluate((element) =>
      element.scrollWidth > element.clientWidth && getComputedStyle(element).textOverflow === 'ellipsis');
    expect(clipped).toBe(true);
  });
}
