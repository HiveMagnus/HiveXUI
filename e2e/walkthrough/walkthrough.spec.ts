// Walks an edition's sidebar from top to bottom and saves a picture of every screen, plus the
// sign-in screen and the home page at a phone's width. See playwright.walkthrough.config.ts.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { FIXED_NOW, installMocks } from '../a11y/mock-runtime';

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Open every closed product and section, so each page's row can be clicked. */
async function openSidebar(page: Page) {
  const nav = page.locator('#product-navigation nav');
  // A section inside a closed product is hidden until the product opens, so go one visible head at a time.
  for (let step = 0; step < 60; step++) {
    const closed = nav.locator('button[aria-expanded="false"]:visible').first();
    const head = await closed.elementHandle({ timeout: 500 }).catch(() => null);
    if (!head) return;
    await head.click();
    // Wait for it to open: a second click on the same head would close it again.
    await page.waitForFunction((element) => element.getAttribute('aria-expanded') === 'true', head);
  }
}

async function settle(page: Page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(400);
}

test('every sidebar screen', async ({ page }, info) => {
  const directory = join('output', 'walkthrough', info.project.name);
  mkdirSync(directory, { recursive: true });
  const unmocked: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.clock.setFixedTime(FIXED_NOW);
  await installMocks(page, unmocked);
  await page.goto('/', { waitUntil: 'networkidle' });
  await expect(page.locator('#product-navigation')).toBeVisible();
  await openSidebar(page);
  const labels = await page.locator('#product-navigation nav .nav-item').evaluateAll((rows) =>
    rows.map((row) => {
      const product = row.closest('.nav-product')?.querySelector('.nav-product__name small')?.textContent ?? row.closest('.nav-product')?.querySelector('.nav-product__name')?.textContent ?? '';
      return [product, row.querySelector('span')?.textContent ?? ''].filter(Boolean).join(' ');
    }),
  );
  expect(labels.length).toBeGreaterThan(5);
  const report: string[] = [];
  for (const [index, label] of labels.entries()) {
    // A fullscreen screen (Studio) has no sidebar: come back for the next row.
    if (!(await page.locator('#product-navigation').isVisible())) await page.goto('/', { waitUntil: 'networkidle' });
    await openSidebar(page);
    const before = errors.length;
    await page.locator('#product-navigation nav .nav-item').nth(index).click();
    await settle(page);
    const name = `${String(index + 1).padStart(2, '0')}-${slug(label)}.png`;
    await page.screenshot({ path: join(directory, name), fullPage: true });
    report.push(`${name}  ${new URL(page.url()).pathname}${new URL(page.url()).search}${errors.length > before ? '  PAGE ERROR: ' + errors.slice(before).join(' | ') : ''}`);
    // Pages that share this sidebar row are tabs above it.
    const related = await page.locator('.page-tabs a:not([aria-current])').evaluateAll((links) => links.map((link) => ({ text: link.textContent ?? '', href: link.getAttribute('href')! })));
    for (const { text, href } of related) {
      const tabErrors = errors.length;
      await page.locator(`.page-tabs a[href="${href}"]`).click();
      await settle(page);
      const tab = `${String(index + 1).padStart(2, '0')}-${slug(`${label} ${text}`)}.png`;
      await page.screenshot({ path: join(directory, tab), fullPage: true });
      report.push(`${tab}  ${new URL(page.url()).pathname}${errors.length > tabErrors ? '  PAGE ERROR: ' + errors.slice(tabErrors).join(' | ') : ''}`);
    }
  }
  await info.attach('screens', { body: report.join('\n'), contentType: 'text/plain' });
  await info.attach('unmocked', { body: [...new Set(unmocked)].join('\n'), contentType: 'text/plain' });
  console.log(`\n[${info.project.name}] ${labels.length} screens\n${report.join('\n')}\n[${info.project.name}] unmocked requests: ${new Set(unmocked).size}\n${[...new Set(unmocked)].map((line) => line.replace(/\?.*$/, '')).filter((line, index, all) => all.indexOf(line) === index).join('\n')}`);
});

test('sign-in screen', async ({ page }, info) => {
  const directory = join('output', 'walkthrough', info.project.name);
  mkdirSync(directory, { recursive: true });
  await page.clock.setFixedTime(FIXED_NOW);
  await installMocks(page, [], { signedOut: true });
  await page.goto('/', { waitUntil: 'networkidle' });
  await settle(page);
  await page.screenshot({ path: join(directory, '00-sign-in.png'), fullPage: true });
});

test.describe('at 390 px', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test('home page and navigation drawer', async ({ page }, info) => {
    const directory = join('output', 'walkthrough', info.project.name);
    mkdirSync(directory, { recursive: true });
    await page.clock.setFixedTime(FIXED_NOW);
    await installMocks(page);
    await page.goto('/', { waitUntil: 'networkidle' });
    await settle(page);
    await page.screenshot({ path: join(directory, '00-home-narrow.png'), fullPage: true });
    await page.getByRole('button', { name: 'Toggle navigation' }).click();
    await expect(page.locator('#product-navigation')).toBeVisible();
    await page.screenshot({ path: join(directory, '00-drawer-narrow.png') });
  });
});
