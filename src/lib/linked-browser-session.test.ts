import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createLinkedBrowserSession } from './linked-browser-session';
import { configureEndpoint } from './transport';

const config = {
  issuer: 'https://ops.example.com/api/oathweave',
  apiPrefix: '/api/oathweave',
  installationId: 'agents-a',
};
const origin = 'https://agents.example.com';
const client = 'hivexui-agents--agents-a';

beforeEach(() => {
  const saved = new Map<string, string>();
  vi.stubGlobal('location', new URL(origin));
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
    removeItem: (key: string) => saved.delete(key),
  });
});
afterEach(() => vi.unstubAllGlobals());

it('uses a distinct authorization origin for an Agent console on the issuer origin', async () => {
  const ownOrigin = new URL(config.issuer).origin;
  vi.stubGlobal('location', new URL(ownOrigin));
  expect(() => createLinkedBrowserSession(config)).toThrow(/separate Ops authorization origin/);
  const authorizationOrigin = 'https://management.example.com';
  const session = createLinkedBrowserSession({ ...config, authorizationOrigin });
  const authorization = new URL(await session.start('/memory'));
  expect(authorization.origin).toBe(authorizationOrigin);
  expect(authorization.pathname).toBe('/auth/authorize');
  expect(authorization.searchParams.get('redirect_uri')).toBe(ownOrigin + '/auth/callback');
  expect(authorization.searchParams.get('client_id')).toBe(client);
  expect(authorization.searchParams.get('code_challenge_method')).toBe('S256');
});

it('refuses an ambiguous or foreign callback without sending the authorization code', async () => {
  const request = vi.fn<typeof fetch>();
  const session = createLinkedBrowserSession(config, request);
  for (const kind of ['duplicates', 'foreign issuer']) {
    const authorization = new URL(await session.start('/memory'));
    const callback = new URL('/auth/callback', origin);
    const state = authorization.searchParams.get('state')!;
    callback.search = new URLSearchParams({ code: 'some-code', state, iss: config.issuer }).toString();
    if (kind === 'duplicates') callback.searchParams.append('state', state);
    else callback.searchParams.set('iss', 'https://foreign.example.com/api/oathweave');
    await expect(session.finish(callback)).rejects.toThrow(/did not match/);
  }
  expect(request).not.toHaveBeenCalled();
});

it('checks the Ops identity and retries a lost rotation for the same audience before the next product', async () => {
  const keys = await generateKeyPair('RS256', { extractable: true });
  const jwk = { ...await exportJWK(keys.publicKey), kid: 'fixture-key', alg: 'RS256', use: 'sig' };
  const sign = (audience: string, claims: Record<string, string>) => new SignJWT(claims)
    .setProtectedHeader({ alg: 'RS256', kid: jwk.kid }).setIssuer(config.issuer).setSubject('example-person')
    .setAudience(audience).setIssuedAt().setExpirationTime('10m').sign(keys.privateKey);
  const shell = await sign('hivexui@agents-a', { hive_installation: config.installationId });
  const atHash = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(shell))).subarray(0, 16).toString('base64url');
  let authorization: URL;
  let idToken: string | undefined;
  let refusedSignOut = true;
  const turns: string[][] = [];
  const request = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
    expect(init?.credentials).toBe('omit');
    expect(init?.redirect).toBe('error');
    const url = new URL(String(input), origin);
    expect(url.origin).toBe(origin);
    if (url.pathname.endsWith('/jwks')) return Response.json({ keys: [jwk] });
    if (url.pathname.endsWith('/userinfo')) {
      expect(new Headers(init?.headers).get('authorization')).toBe('Bearer ' + shell);
      return Response.json({ sub: 'example-person', preferred_username: 'example-user', roles: ['agent'] });
    }
    const fields = new URLSearchParams(String(init?.body));
    expect(fields.get('client_id')).toBe(client);
    if (url.pathname.endsWith('/logout')) {
      expect(fields.get('id_token_hint')).toBe(idToken);
      expect(url.search).toBe('');
      return Response.json({ signedOut: !refusedSignOut });
    }
    if (fields.get('grant_type') === 'authorization_code') {
      const verifier = fields.get('code_verifier')!;
      const challenge = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))).toString('base64url');
      expect(challenge).toBe(authorization.searchParams.get('code_challenge'));
      expect(fields.get('redirect_uri')).toBe(origin + '/auth/callback');
      idToken = await sign(client, { nonce: authorization.searchParams.get('nonce')!, at_hash: atHash });
      return Response.json({ access_token: shell, refresh_token: 'fixture-original', expires_in: 600, token_type: 'Bearer', id_token: idToken });
    }
    const audience = fields.get('audience')!;
    turns.push([fields.get('refresh_token')!, audience]);
    if (turns.length === 1) throw new TypeError('fixture response dropped');
    return Response.json({ access_token: await sign(audience, { hive_installation: config.installationId }),
      refresh_token: 'fixture-successor-' + turns.length, expires_in: 600, token_type: 'Bearer' });
  });
  const session = createLinkedBrowserSession(config, request);
  authorization = new URL(await session.start('/memory/search?q=example#results'));
  expect(authorization.href).toMatch(/^https:\/\/ops\.example\.com\/auth\/authorize\?/);
  const callback = new URL('/auth/callback', origin);
  callback.search = new URLSearchParams({ code: 'fixture-code', iss: config.issuer, state: authorization.searchParams.get('state')! }).toString();
  await expect(session.finish(callback)).resolves.toBe('/memory/search?q=example#results');
  await expect(session.finish(callback)).rejects.toThrow(/did not match/);
  await expect(session.me()).resolves.toMatchObject({ user: { id: 'example-person', username: 'example-user', roles: ['agent'] } });
  await expect(session.ensure('hivemem')).rejects.toThrow(/response dropped/);
  await session.ensure('hiveskills');
  expect(turns).toEqual([
    ['fixture-original', 'hivemem@agents-a'],
    ['fixture-original', 'hivemem@agents-a'],
    ['fixture-successor-2', 'hiveskills@agents-a'],
  ]);
  await expect(session.logout()).rejects.toThrow(/did not confirm/);
  await expect(session.me()).resolves.toMatchObject({ user: { id: 'example-person' } });
  refusedSignOut = false;
  await session.logout();
  await expect(session.me()).rejects.toMatchObject({ status: 401 });
});

it.each(['verified', 'different session', 'stale identity', 'skills approval'] as const)(
  'binds step-up to the existing Ops session and verifies the requested product (%s)',
  async outcome => {
    configureEndpoint('emberpath', '/api/emberpath');
    const keys = await generateKeyPair('RS256', { extractable: true });
    const jwk = { ...await exportJWK(keys.publicKey), kid: 'fixture-key', alg: 'RS256', use: 'sig' };
    const sign = (audience: string, claims: Record<string, string | number>) =>
      new SignJWT(claims).setProtectedHeader({ alg: 'RS256', kid: jwk.kid }).setIssuer(config.issuer)
        .setSubject('example-person').setAudience(audience).setIssuedAt().setExpirationTime('10m').sign(keys.privateKey);
    const navigate = vi.fn<(url: string) => void>();
    const challenge = 'd'.repeat(43);
    const authenticatedAfter = Math.floor(Date.now() / 1000);
    let authorization: URL;
    let productProof = 0;
    const request = vi.fn<typeof fetch>().mockImplementation(async (input, init) => {
      const url = new URL(String(input), origin);
      expect(init?.credentials).toBe('omit');
      if (url.pathname.endsWith('/jwks')) return Response.json({ keys: [jwk] });
      if (url.pathname.endsWith('/step-up/challenge'))
        return Response.json({ nonce: challenge, startedAt: new Date(authenticatedAfter * 1000).toISOString() });
      if (url.pathname.endsWith('/step-up')) {
        expect(new Headers(init?.headers).get('authorization')).toMatch(/^Bearer /);
        expect(JSON.parse(String(init?.body))).toEqual({ idToken: expect.any(String) });
        productProof++;
        return Response.json({ ok: true });
      }
      expect(url.pathname).toBe('/api/oathweave/oauth/token');
      const fields = new URLSearchParams(String(init?.body));
      const verified = authorization.searchParams.get('prompt') === 'login';
      const sessionId = verified && outcome === 'different session' ? 'replacement-session' : 'original-session';
      const authTime = verified && outcome !== 'stale identity' ? authenticatedAfter : authenticatedAfter - 301;
      const access = await sign(fields.get('audience') ?? 'hivexui@agents-a', {
        hive_installation: config.installationId, sessionId, auth_time: authTime,
      });
      const atHash = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(access)))
        .subarray(0, 16).toString('base64url');
      const idToken = await sign(client, { nonce: authorization.searchParams.get('nonce')!, at_hash: atHash, sid: sessionId,
        auth_time: authTime });
      return Response.json({ access_token: access, refresh_token: 'fixture-refresh', expires_in: 600,
        token_type: 'Bearer', id_token: idToken });
    });
    const callback = () => {
      const url = new URL('/auth/callback', origin);
      url.search = new URLSearchParams({ code: 'fixture-code', iss: config.issuer, state: authorization.searchParams.get('state')! }).toString();
      return url;
    };
    const before = createLinkedBrowserSession(config, request, navigate);
    authorization = new URL(await before.start('/?page=keys'));
    await before.finish(callback());
    await expect(before.stepUp(outcome === 'skills approval' ? 'hiveskills' : 'emberpath')).rejects.toThrow(/submit the operation again/);
    authorization = new URL(navigate.mock.calls[0]![0]);
    if (outcome === 'skills approval') expect(authorization.searchParams.get('nonce')).not.toBe(challenge);
    else expect(authorization.searchParams.get('nonce')).toBe(challenge);
    expect(authorization.searchParams.get('prompt')).toBe('login');
    expect(sessionStorage.getItem('hive.agent.authorization')).not.toContain('fixture-refresh');
    const after = createLinkedBrowserSession(config, request);
    if (outcome === 'verified' || outcome === 'skills approval') await expect(after.finish(callback())).resolves.toBe('/');
    else await expect(after.finish(callback())).rejects.toThrow(/did not renew the same/);
    expect(productProof).toBe(outcome === 'verified' ? 1 : 0);
    await expect(after.finish(callback())).rejects.toThrow(/did not match/);
  },
);
