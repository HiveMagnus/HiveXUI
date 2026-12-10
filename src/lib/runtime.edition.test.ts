// runtime.json's optional `edition`, and the edition's say over which products count as installed.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const config = {
  schema: 1,
  mode: 'legacy',
  products: { emberpath: '/api/emberpath', magnus: '/api/magnus' },
};

function serve(body: unknown) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })));
}

beforeEach(() => vi.resetModules());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.doUnmock('@edition/brand');
  vi.doUnmock('@edition/products');
});

describe('the edition in runtime.json', () => {
  it('is optional, and accepts only an edition that exists', async () => {
    const { runtimeSchema } = await import('./runtime');
    expect(runtimeSchema.safeParse(config).success).toBe(true);
    for (const edition of ['suite', 'ops', 'agents']) expect(runtimeSchema.safeParse({ ...config, edition }).success).toBe(true);
    for (const edition of ['Ops', 'all', '', 1, null]) expect(runtimeSchema.safeParse({ ...config, edition }).success).toBe(false);
  });

  it('starts when runtime.json names no edition, or the one that was built', async () => {
    const { initializeRuntime } = await import('./runtime');
    serve(config);
    await expect(initializeRuntime()).resolves.toBeUndefined();
    serve({ ...config, edition: 'suite' });
    await expect(initializeRuntime()).resolves.toBeUndefined();
  });

  it('refuses to start as another edition, and says which UI this is and which was asked for', async () => {
    const { EditionMismatch, initializeRuntime } = await import('./runtime');
    serve({ ...config, edition: 'ops' });
    const refusal = await initializeRuntime().catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(EditionMismatch);
    expect((refusal as Error).message).toBe(
      'This is the HiveXUI UI (edition "suite"), but runtime.json says this installation serves the "ops" edition. ' +
        'Install the UI image for that edition, or correct "edition" in runtime.json, then reload.',
    );
  });

  it('names the built edition in the refusal of an Agents build', async () => {
    vi.doMock('@edition/brand', () => import('../editions/agents/brand'));
    vi.doMock('@edition/products', () => import('../editions/agents/products'));
    const { EditionMismatch, initializeRuntime } = await import('./runtime');
    serve({ ...config, edition: 'ops' });
    const refusal = await initializeRuntime().catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(EditionMismatch);
    expect((refusal as Error).message).toContain('This is the Hive:Magnus Agents UI (edition "agents")');
    serve({ ...config, edition: 'agents' });
    await expect(initializeRuntime()).resolves.toBeUndefined();
  });
});

describe('the products an edition counts as installed', () => {
  it('counts whatever runtime.json configures in the suite edition', async () => {
    const { initializeRuntime, productInstalled } = await import('./runtime');
    serve(config);
    await initializeRuntime();
    expect(productInstalled('emberpath')).toBe(true);
    expect(productInstalled('magnus')).toBe(true);
  });

  it('never counts a product the edition lacks, even when runtime.json configures it', async () => {
    vi.doMock('@edition/products', () => import('../editions/agents/products'));
    const { initializeRuntime, productEnabled, productInstalled } = await import('./runtime');
    serve(config);
    await initializeRuntime();
    expect(productInstalled('emberpath')).toBe(true);
    expect(productInstalled('magnus')).toBe(false);
    expect(productEnabled('magnus')).toBe(false);
  });
});
