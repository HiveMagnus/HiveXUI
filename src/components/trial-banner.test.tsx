import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const config = { schema: 1, mode: 'legacy', products: { magnus: '/api/magnus' } };

async function banner(body: object) {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(body)));
  const { initializeRuntime } = await import('../lib/runtime');
  await initializeRuntime();
  const { TrialBanner } = await import('./trial-banner');
  return renderToStaticMarkup(<TrialBanner />);
}

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

describe('the trial banner', () => {
  it('says the two servers are not isolated when runtime.json marks a trial', async () => {
    expect(await banner({ ...config, trial: true })).toContain('Both servers share this machine. They are not isolated.');
  });

  it('is absent from every other installation, whose runtime.json has no such field', async () => {
    expect(await banner(config)).toBe('');
  });

  it('accepts only true, so a mistyped value cannot hide the banner', async () => {
    const { runtimeSchema } = await import('../lib/runtime');
    for (const trial of [false, 'true', 1, null]) expect(runtimeSchema.safeParse({ ...config, trial }).success).toBe(false);
  });
});
