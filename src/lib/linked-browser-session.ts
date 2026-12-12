import { createRemoteJWKSet, customFetch, jwtVerify } from 'jose';
import { z } from 'zod';
import { HiveApiError } from './api-error';
import { sessionEnded } from './session-events';
import { clearAccess, productPrefix, rememberAccess, type Product } from './transport';

const callbackPath = '/auth/callback';
const pendingKey = 'hive.agent.authorization';
const maxAgeMs = 10 * 60_000;
const opaque = z.string().regex(/^[a-zA-Z0-9_~-]{43}$/);
const stepUpBinding = z.object({ product: z.enum(['emberpath', 'hiveskills']), subject: z.string().min(1),
  sessionId: z.string().min(1), authenticatedAfter: z.number().int() });
const pendingAuthorization = z.object({
  state: opaque,
  verifier: opaque,
  nonce: opaque,
  returnPath: z.string(),
  startedAt: z.number().int(),
  issuer: z.string(),
  clientId: z.string(),
  stepUp: stepUpBinding.optional(),
});
const rotatingCredential = z.object({
  access_token: z.string().min(1).max(16_384),
  refresh_token: z.string().min(1).max(4096),
  token_type: z.literal('Bearer'),
  expires_in: z.number().int().min(1).max(900),
});
const initialCredential = rotatingCredential.extend({ id_token: z.string().min(1).max(16_384) });
const profile = z.object({ sub: z.string().min(1), preferred_username: z.string().optional(), roles: z.array(z.string()).default([]) });

function encode(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function randomBinding(): string {
  return encode(crypto.getRandomValues(new Uint8Array(32)));
}

async function hash(value: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
}

function localRoute(value: string): string {
  if (!value.startsWith('/') || value.startsWith('//') || /[\\\u0000-\u001f]/u.test(value)) return '/';
  const url = new URL(value, location.origin);
  return url.origin === location.origin && url.pathname !== callbackPath ? url.pathname + url.search + url.hash : '/';
}

export function createLinkedBrowserSession(config: { issuer: string; apiPrefix: string; authorizationOrigin?: string | undefined; installationId: string },
  request = fetch, navigate = (url: string) => location.assign(url)) {
  const clientId = 'hivexui-agents--' + config.installationId;
  const shellAudience = 'hivexui@' + config.installationId;
  const issuer = new URL(config.issuer);
  const origin = config.authorizationOrigin ?? issuer.origin;
  const authorization = new URL(origin);
  if (authorization.protocol !== 'https:' || origin !== authorization.origin || origin === location.origin)
    throw new Error('The linked Agent server requires a separate Ops authorization origin');
  const authorizationUrl = new URL('/auth/authorize', origin);
  const redirectUri = location.origin + callbackPath;
  const keys = createRemoteJWKSet(new URL(config.apiPrefix + '/oauth/jwks', location.origin), {
    [customFetch]: (url, init) => request(url, { ...init, redirect: 'error', credentials: 'omit' }),
  });
  let generation = 0;
  let subject: string | undefined;
  let sessionId: string | undefined;
  let refreshToken: string | undefined;
  let idToken: string | undefined;
  let unresolved: { product?: Product; audience: string } | undefined;
  let turn: Promise<void> = Promise.resolve();
  const access = new Map<string, { token: string; expiresAt: number; authTime?: number }>();

  async function start(returnPath: string, verification?: z.infer<typeof stepUpBinding> & { nonce: string }): Promise<string> {
    const binding = { state: randomBinding(), verifier: randomBinding(), nonce: verification?.nonce ?? randomBinding(),
      returnPath: localRoute(returnPath), startedAt: Date.now(), issuer: config.issuer, clientId,
      ...(verification ? { stepUp: stepUpBinding.parse(verification) } : {}) };
    const challenge = encode(await hash(binding.verifier));
    sessionStorage.setItem(pendingKey, JSON.stringify(binding));
    const to = new URL(authorizationUrl);
    to.search = new URLSearchParams({ response_type: 'code', client_id: clientId, redirect_uri: redirectUri,
      code_challenge: challenge, code_challenge_method: 'S256', scope: 'openid profile', state: binding.state, nonce: binding.nonce }).toString();
    if (verification) to.searchParams.set('prompt', 'login');
    return to.href;
  }

  async function oauth(path: string, init?: RequestInit): Promise<Response> {
    const response = await request(config.apiPrefix + '/oauth/' + path, {
      ...init, cache: 'no-store', credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new HiveApiError(response.status, 'The Ops server refused Agent server sign-in');
    return response;
  }

  const exchange = (fields: Record<string, string>) => oauth('token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, ...fields }),
  });

  async function verifyAccess(token: string, audience: string, person: string) {
    const { payload } = await jwtVerify(token, keys, {
      algorithms: ['RS256'], issuer: config.issuer, audience, subject: person, requiredClaims: ['iat', 'exp'],
    });
    if (payload.aud !== audience || payload.hive_installation !== config.installationId)
      throw new Error('This credential belongs to another installation or product');
    return payload;
  }

  async function submitStepUp(path: string, body?: object): Promise<Response> {
    const product = 'emberpath';
    await ensureAudience(product + '@' + config.installationId, product);
    const prefix = productPrefix(product);
    const token = access.get(product + '@' + config.installationId)?.token;
    if (!prefix || !token) throw new Error('Emberpath identity verification is unavailable');
    const response = await request(prefix + path, { method: 'POST', cache: 'no-store',
      credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(30_000),
      headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}) });
    if (!response.ok) throw new HiveApiError(response.status, 'Emberpath refused identity verification');
    return response;
  }

  async function stepUp(product: Product): Promise<void> {
    if ((product !== 'emberpath' && product !== 'hiveskills') || !subject || !sessionId)
      throw new Error('Identity verification is unavailable for this session');
    const person = subject;
    const session = sessionId;
    const started = generation;
    const challenge = product === 'emberpath'
      ? z.object({ nonce: opaque, startedAt: z.iso.datetime({ offset: true }) })
        .parse(await (await submitStepUp('/auth/step-up/challenge')).json())
      : { nonce: randomBinding(), startedAt: new Date(Date.now() - 30_000).toISOString() };
    if (started !== generation) throw new Error('Agent server sign-in ended');
    const returnTo = await start(location.pathname + location.search + location.hash, {
      product, subject: person, sessionId: session, nonce: challenge.nonce,
      authenticatedAfter: Math.floor(Date.parse(challenge.startedAt) / 1000),
    });
    if (started !== generation) throw new Error('Agent server sign-in ended');
    navigate(returnTo);
    // End the refused request immediately, including if the browser has not navigated yet.
    throw new Error('Complete verification on the Ops server, then submit the operation again.');
  }

  async function finish(url: URL): Promise<string> {
    const raw = sessionStorage.getItem(pendingKey);
    sessionStorage.removeItem(pendingKey);
    const saved = pendingAuthorization.safeParse(raw === null ? null : JSON.parse(raw));
    if (!saved.success || saved.data.issuer !== config.issuer || saved.data.clientId !== clientId ||
        Date.now() < saved.data.startedAt || Date.now() - saved.data.startedAt > maxAgeMs ||
        url.origin !== location.origin || url.pathname !== callbackPath ||
        url.searchParams.getAll('state').length !== 1 || url.searchParams.get('state') !== saved.data.state ||
        url.searchParams.getAll('iss').length !== 1 || url.searchParams.get('iss') !== config.issuer)
      throw new Error('The Agent server sign-in request expired or did not match. Sign in again from this server.');
    if (url.searchParams.has('error')) throw new Error('The Ops server did not approve sign-in to this Agent server');
    const code = url.searchParams.get('code');
    if (!code || code.length > 2048 || url.searchParams.getAll('code').length !== 1)
      throw new Error('The Ops server did not return an authorization code');
    const started = generation;
    const answer = initialCredential.parse(await (await exchange({ grant_type: 'authorization_code',
      code, code_verifier: saved.data.verifier, redirect_uri: redirectUri })).json());
    const { payload } = await jwtVerify(answer.id_token, keys, {
      algorithms: ['RS256'], issuer: config.issuer, audience: clientId, requiredClaims: ['sub', 'iat', 'exp'], maxTokenAge: '5m',
    });
    if (!payload.sub || payload.nonce !== saved.data.nonce || payload.at_hash !== encode((await hash(answer.access_token)).slice(0, 16)))
      throw new Error('The Ops identity token did not bind this sign-in');
    const shell = await verifyAccess(answer.access_token, shellAudience, payload.sub);
    const verification = saved.data.stepUp;
    if (verification && (verification.subject !== payload.sub || payload.sid !== verification.sessionId ||
        shell.sessionId !== verification.sessionId || typeof payload.auth_time !== 'number' ||
        payload.auth_time < verification.authenticatedAfter))
      throw new Error('The verification did not renew the same Agent server session');
    if (started !== generation) throw new Error('Agent server sign-in ended');
    subject = payload.sub;
    sessionId = typeof shell.sessionId === 'string' && shell.sessionId === payload.sid ? shell.sessionId : undefined;
    idToken = answer.id_token;
    refreshToken = answer.refresh_token;
    access.set(shellAudience, { token: answer.access_token, expiresAt: Date.now() + answer.expires_in * 1000 });
    if (verification) {
      try {
        if (verification.product === 'emberpath') {
          z.object({ ok: z.literal(true) }).parse(await (await submitStepUp('/auth/step-up', { idToken: answer.id_token })).json());
        } else {
          const audience = 'hiveskills@' + config.installationId;
          await ensureAudience(audience, 'hiveskills');
          const authTime = access.get(audience)?.authTime;
          if (authTime === undefined || authTime < verification.authenticatedAfter)
            throw new Error('The HiveSkills credential did not record the recent verification');
        }
      } catch (error) {
        invalidate();
        throw error;
      }
    }
    return localRoute(saved.data.returnPath);
  }

  function invalidate(): void {
    generation++;
    subject = undefined;
    sessionId = undefined;
    refreshToken = undefined;
    idToken = undefined;
    unresolved = undefined;
    access.clear();
    clearAccess();
  }

  async function rotate(target: { audience: string; product?: Product }, started: number): Promise<void> {
    if (!subject || !refreshToken || started !== generation) throw new HiveApiError(401, 'Sign in through Ops');
    const person = subject;
    unresolved = target;
    let response: Response;
    try {
      response = await exchange({ grant_type: 'refresh_token', refresh_token: refreshToken, audience: target.audience });
    } catch (error) {
      if (error instanceof HiveApiError && [400, 401, 403].includes(error.status) && started === generation) {
        invalidate();
        sessionEnded('expired');
      }
      throw error;
    }
    const answer = rotatingCredential.parse(await response.json());
    const renewed = await verifyAccess(answer.access_token, target.audience, person);
    if (sessionId && renewed.sessionId !== sessionId) throw new Error('The Ops session changed');
    if (started !== generation) throw new Error('Agent server sign-in ended');
    refreshToken = answer.refresh_token;
    unresolved = undefined;
    const expiresAt = Date.now() + answer.expires_in * 1000;
    access.set(target.audience, { token: answer.access_token, expiresAt,
      ...(typeof renewed.auth_time === 'number' ? { authTime: renewed.auth_time } : {}) });
    if (target.product) rememberAccess(target.product, answer.access_token, expiresAt);
  }

  function ensureAudience(audience: string, product?: Product): Promise<void> {
    const started = generation;
    const operation = turn.then(async () => {
      if (started !== generation || !subject) throw new HiveApiError(401, 'Sign in through Ops');
      const current = access.get(audience);
      if (current && current.expiresAt > Date.now() + 30_000) {
        if (product) rememberAccess(product, current.token, current.expiresAt);
        return;
      }
      // Recover a lost response using its exact audience before spending another token in the family.
      if (unresolved && unresolved.audience !== audience) await rotate(unresolved, started);
      await rotate({ audience, ...(product ? { product } : {}) }, started);
    });
    turn = operation.catch(() => {});
    return operation;
  }

  async function me() {
    await ensureAudience(shellAudience);
    const token = access.get(shellAudience)?.token;
    if (!token) throw new HiveApiError(401, 'Sign in through Ops');
    const result = profile.parse(await (await oauth('userinfo', { headers: { Authorization: 'Bearer ' + token } })).json());
    if (result.sub !== subject) {
      invalidate();
      throw new HiveApiError(401, 'The Ops identity changed');
    }
    return { user: { id: result.sub, username: result.preferred_username ?? result.sub, permissions: [], roles: result.roles } };
  }

  function logout(): Promise<void> {
    const started = generation;
    const operation = turn.then(async () => {
      if (started !== generation || !idToken) return;
      const result = await oauth('logout', {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: clientId, id_token_hint: idToken }),
      });
      if (!(z.object({ signedOut: z.boolean() }).parse(await result.json())).signedOut)
        throw new Error('Ops did not confirm sign-out');
      if (started === generation) invalidate();
    });
    turn = operation.catch(() => {});
    return operation;
  }

  return {
    start, finish, me, logout, invalidate, stepUp,
    ensure: (product: Product) => ensureAudience(product + '@' + config.installationId, product),
  };
}
