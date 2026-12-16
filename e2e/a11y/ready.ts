import type { Page } from '@playwright/test';

// Call after the state-specific locator is ready. Wait for fonts and finite
// entry transitions, without waiting on looping progress indicators.
export async function settleLayout(page: Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    await Promise.allSettled(document.getAnimations()
      .filter(animation => animation.playState === 'running' && Number.isFinite(animation.effect?.getComputedTiming().endTime))
      .map(animation => animation.finished));
  });
}
