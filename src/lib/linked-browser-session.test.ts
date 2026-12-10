import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createLinkedBrowserSession } from './linked-browser-session';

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
