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

describe('local sign-in, which is Cindertrace\'s', () => {
  const local = { schema: 1, mode: 'local', products: { cindertrace: '/api/cindertrace' } };
  const suite = {
    schema: 1,
    products: { cindertrace: '/api/cindertrace', hivemem: '/api/hivemem' },
    identity: { issuer: 'https://identity.example.com', apiPrefix: '/api/oathweave', clients: { cindertrace: 'hivexui-cindertrace', hivemem: 'hivexui-hivemem' } },
  };
  const chosenBefore = () => vi.stubGlobal('sessionStorage', { getItem: () => 'cindertrace' });

  it('starts in the suite and Ops editions', async () => {
    const first = await import('./runtime');
    serve(local);
    await expect(first.initializeRuntime()).resolves.toBeUndefined();
    expect(first.localSignIn()).toBe(true);
    vi.resetModules();
    vi.doMock('@edition/brand', () => import('../editions/ops/brand'));
    vi.doMock('@edition/products', () => import('../editions/ops/products'));
    const ops = await import('./runtime');
    serve(local);
    await expect(ops.initializeRuntime()).resolves.toBeUndefined();
    expect(ops.localSignIn()).toBe(true);
  });

  it('is refused by an Agents build, with what to do about it', async () => {
    vi.doMock('@edition/brand', () => import('../editions/agents/brand'));
    vi.doMock('@edition/products', () => import('../editions/agents/products'));
    const { LocalSignInUnsupported, StartRefused, initializeRuntime, localSignIn } = await import('./runtime');
    serve(local);
    const refusal = await initializeRuntime().catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(LocalSignInUnsupported);
    expect(refusal).toBeInstanceOf(StartRefused);
    expect((refusal as Error).message).toBe(
      'This is the Hive:Magnus Agents UI (edition "agents"), and runtime.json sets "mode" to "local". ' +
        'Local sign-in is not supported on an Agent server: it signs in to Cindertrace, which is on the Ops server. ' +
        'Set "mode" to "suite" in runtime.json, or use the Ops UI for local sign-in, then reload.',
    );
    expect(localSignIn()).toBe(false);
  });

  it('is the recovery sign-in of a suite installation in the suite edition, once chosen', async () => {
    chosenBefore();
    const { initializeRuntime, localSignIn, localSignInOffered } = await import('./runtime');
    serve(suite);
    await initializeRuntime();
    expect(localSignInOffered()).toBe(true);
    expect(localSignIn()).toBe(true);
  });

  it('is never the recovery sign-in of an Agents build, even where it was chosen before', async () => {
    chosenBefore();
    vi.stubGlobal('location', new URL('https://console.example.com/')); // suite sign-in reads the origin
    vi.doMock('@edition/products', () => import('../editions/agents/products'));
    const { initializeRuntime, localSignIn, localSignInOffered } = await import('./runtime');
    serve(suite);
    await initializeRuntime();
    expect(localSignInOffered()).toBe(false);
    expect(localSignIn()).toBe(false);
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
