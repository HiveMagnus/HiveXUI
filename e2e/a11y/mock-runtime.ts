// Serves the made-up installation (demo/handlers.ts) to a page through Playwright request
// interception, for browser tests that need no backends. Unmocked API calls get a 404.
import type { Page } from '@playwright/test';
import { ALL_ROUTES, answerFrom, answerIdentity, NOW_MS, RUNTIME, type MockRequest } from '../../demo/handlers';

export * from '../../demo/handlers';

/** The browser clock tests freeze at, so relative times read the same on every run. */
export const FIXED_NOW = new Date(NOW_MS);

/** Serve the runtime and product APIs from fixtures. `log` collects requests that had no fixture. */
export async function installMocks(page: Page, log: string[] = [], options: { signedOut?: boolean } = {}): Promise<string[]> {
  // Match the browser clock, which most tests freeze, before installing the routes.
  // A token exchange can still be in flight when the page closes.
  const now = Math.floor((await page.evaluate(() => Date.now())) / 1000);
  // Chat opens a websocket; accept it locally (never forwarded) so the page shows "Connected".
  await page.routeWebSocket(/\/api\/chat\/api\/v4\/websocket/, () => {});
  await page.route(/\/runtime\.json(\?.*)?$/, (route) => route.fulfill({ json: RUNTIME }));
  await page.route(/\/api\//, async (route) => {
    const url = new URL(route.request().url());
    const target = url.pathname + url.search;
    const request: MockRequest = { method: route.request().method(), json: () => route.request().postDataJSON() as unknown };
    const answer = await answerIdentity(target, request, { signedOut: options.signedOut ?? false, now }) ?? answerFrom(ALL_ROUTES, url, request);
    if (!answer) {
      log.push(`UNMOCKED ${request.method} ${target}`);
      return route.fulfill({ status: 404, json: { error: 'not mocked', message: 'not mocked' } });
    }
    if ('bytes' in answer) return route.fulfill({ status: answer.status, body: Buffer.from(answer.bytes), contentType: answer.contentType });
    return route.fulfill({ status: answer.status, json: answer.json });
  });
  return log;
}
