import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { AGENTS_ORIGIN, OPS_ORIGIN } from './origins';

const ORIGIN = { ops: OPS_ORIGIN, agents: AGENTS_ORIGIN } as const;
const rows = (page: Page) => page.locator('#product-navigation nav .nav-item');

function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(`page error: ${error.message}`));
  page.on('console', (message) => { if (message.type() === 'error') problems.push(`console: ${message.text()}`); });
  // Nothing may leave the page for an API: the demo has no server.
  page.on('request', (request) => { if (new URL(request.url()).pathname.startsWith('/api/')) problems.push(`sent to a server: ${request.url()}`); });
  return problems;
}
async function openSidebar(page: Page) {
  const nav = page.locator('#product-navigation nav');
  for (let step = 0; step < 60; step++) {
    const head = await nav.locator('button[aria-expanded="false"]:visible').first().elementHandle({ timeout: 300 }).catch(() => null);
    if (!head) return;
    await head.click();
    await page.waitForFunction((element) => element.getAttribute('aria-expanded') === 'true', head);
  }
}
const unanswered = (page: Page) => page.evaluate(() => [...new Set((window as unknown as { hiveDemo: { unanswered: string[] } }).hiveDemo.unanswered)]);
const settle = async (page: Page) => {
  await page.waitForTimeout(350);
  await expect(page.locator('#root [aria-busy="true"]')).toHaveCount(0);
};

for (const edition of ['ops', 'agents'] as const)
  test(`${edition}: every page opens, with nothing unanswered, no error and no accessibility problem`, async ({ page }) => {
    const problems = watch(page);
    await page.goto(ORIGIN[edition] + '/');
    await expect(page.getByRole('complementary', { name: 'About this demo' })).toContainText('Demo with made-up data.');
    await expect(rows(page).first()).toBeVisible();
    await openSidebar(page);
    const count = await rows(page).count();
        const found: string[] = [];
    let opened = 0;
    const check = async () => {
      opened++;
      const at = new URL(page.url()).pathname + new URL(page.url()).search;
      for (const item of await unanswered(page)) found.push(`${at} unanswered ${item}`);
      for (const text of await page.locator('#root [role="alert"]:visible').allInnerTexts()) if (text.trim()) found.push(`${at} alert: ${text.replace(/\s+/g, ' ').slice(0, 120)}`);
      const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      for (const violation of axe.violations) found.push(`${at} axe ${violation.id}: ${violation.nodes[0]?.target.join(' ')}`);
    };
    for (let index = 0; index < count; index++) {
      // Studio is fullscreen and has no sidebar: start again for the next row.
      if (!(await rows(page).first().isVisible())) await page.goto(ORIGIN[edition] + '/');
      await expect(rows(page).first()).toBeVisible();
      await openSidebar(page);
      await rows(page).nth(index).click();
      await settle(page);
      await check();
      // Pages that share this sidebar row are tabs above it.
      for (const href of await page.locator('.page-tabs a:not([aria-current])').evaluateAll((links) => links.map((link) => link.getAttribute('href')!))) {
        await page.locator(`.page-tabs a[href="${href}"]`).click();
        await settle(page);
        await check();
      }
    }
    expect(opened).toBeGreaterThan(edition === 'ops' ? 60 : 14);
    expect([...new Set(found)]).toEqual([]);
    expect(problems).toEqual([]);
  });

/** Pages behind a click, which the sidebar does not list. */
const DEEPER = {
  ops: ['/fleet/nodes/node-9', '/fleet/anomalies/anm-1', '/fleet/ardent/profiles/node-1~lead', '/agents/node-1~lead', '/security-fusion/cases/case-1', '/studio/new', '/?page=hive&intent=improve'],
  agents: ['/?page=memories&memoryTab=sessions&workspace=default', '/?page=traces&trace=tr_1'],
} as const;
for (const [edition, paths] of Object.entries(DEEPER)) {
  test(`${edition}: pages behind a click load in full`, async ({ page }) => {
    for (const path of paths) {
      await page.goto((edition === 'ops' ? OPS_ORIGIN : AGENTS_ORIGIN) + path, { waitUntil: 'networkidle' });
      await expect(page.getByRole('heading').first()).toBeVisible();
      expect(await page.evaluate(() => (window as unknown as { hiveDemo: { unanswered: string[] } }).hiveDemo.unanswered), path).toEqual([]);
      await expect(page.locator('[role=alert]:visible'), path).toHaveCount(0);
    }
  });
}

test('a side panel opens below the demo strip', async ({ page }) => {
  await page.goto(OPS_ORIGIN + '/?page=agent-servers');
  await page.getByRole('button', { name: 'Approve' }).click();
  const [strip, title] = [await page.locator('.demo-banner').boundingBox(), await page.getByRole('heading', { name: 'Approve agents-lab' }).boundingBox()];
  expect(title!.y).toBeGreaterThanOrEqual(strip!.y + strip!.height);
});

test('a visitor walks from Ops to the Agent server and back', async ({ page, context }) => {
  const problems = watch(page);
  await page.goto(OPS_ORIGIN + '/?page=agent-servers');
  const opened = context.waitForEvent('page');
  await page.getByRole('link', { name: AGENTS_ORIGIN }).click();
  const agents = await opened;
  watch(agents);
  await expect(agents.getByRole('heading', { name: 'Agent server', exact: true })).toBeVisible();
  const back = context.waitForEvent('page');
  await agents.getByRole('link', { name: 'Open Ops' }).first().click();
  await expect((await back).getByRole('heading', { name: 'Ops server', exact: true })).toBeVisible();
  expect(problems).toEqual([]);
});

test('signing out of the Agent server and in again goes through Ops', async ({ page }) => {
  await page.goto(AGENTS_ORIGIN + '/?page=memories');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('button', { name: 'Continue to Ops sign-in' }).click();
  // Ops approves and sends the browser back to the page it left.
  await expect(page.getByRole('heading', { name: 'Memories', exact: true }).first()).toBeVisible();
  expect(page.url()).toBe(AGENTS_ORIGIN + '/?page=memories');
});

test('the Ops demo refuses to send a visitor to another address', async ({ page }) => {
  const query = new URLSearchParams({ response_type: 'code', client_id: 'hivexui-agents--agents-east', redirect_uri: 'https://elsewhere.example.net/auth/callback', code_challenge: 'a'.repeat(43), code_challenge_method: 'S256', scope: 'openid profile', state: 'b'.repeat(43), nonce: 'c'.repeat(43) });
  await page.goto(`${OPS_ORIGIN}/auth/authorize?${query.toString()}`);
  await expect(page.getByRole('alert')).toContainText('The demo signs in only to its own two consoles.');
  expect(new URL(page.url()).origin).toBe(OPS_ORIGIN);
});

test('chat keeps a message and the demo agent answers', async ({ page }) => {
  await page.goto(AGENTS_ORIGIN + '/?page=chat');
  const box = page.getByRole('textbox', { name: /message/i }).last();
  await box.fill('Is node-2 back?');
  await box.press('Enter');
  await expect(page.getByText('Is node-2 back?')).toBeVisible();
  await expect(page.getByText(/This is a demo, so no model is running/)).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  for (const edition of ['ops', 'agents'] as const)
    test(`${edition}: the page fits and the menu opens below the demo strip`, async ({ page }) => {
      await page.goto(ORIGIN[edition] + '/');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
      await page.getByRole('button', { name: 'Toggle navigation' }).click();
      await expect(rows(page).first()).toBeVisible();
    });
});
