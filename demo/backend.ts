// The demo's backend: every answer the console asks for, made in the page. Nothing is sent
// anywhere. What a visitor changes lives in this module's memory, so a reload starts again.
import { ALL_ROUTES, answerFrom, answerIdentity, ISSUER, NOW_MS, publicKeys, RUNTIME, signIdentity, signToken, type MockAnswer, type MockRequest, type Route } from './handlers';
import { AGENT_CLIENT, AGENT_SERVER, AGENTS_ORIGIN, OPS_ORIGIN } from './origins';
import { showcaseRoutes } from './showcase';
import { chatRoutes, type ChatEvent } from './chat';

export type DemoEdition = 'ops' | 'agents';
const PRODUCTS: Record<DemoEdition, ReadonlyArray<keyof typeof RUNTIME.products>> = {
  ops: ['oathweave', 'magnus', 'cindertrace', 'embermend', 'ardentstudio'],
  agents: ['emberpath', 'hivemem', 'hiveskills', 'chattermost'],
};

export const demoRuntime = (edition: DemoEdition) => ({
  schema: 1,
  edition,
  products: Object.fromEntries(PRODUCTS[edition].map((id) => [id, RUNTIME.products[id]])),
  identity: {
    issuer: ISSUER,
    apiPrefix: '/api/iam',
    clients: Object.fromEntries(PRODUCTS[edition].map((id) => [id, edition === 'agents' ? AGENT_CLIENT : `hivexui-${id}`])),
    ...(edition === 'agents' ? { authorizationOrigin: OPS_ORIGIN, linkedInstallationId: AGENT_SERVER } : {}),
  },
});

// ---------------------------------------------------------------- time
const ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/;
const YEAR = 366 * 86_400_000;
/** Moves every time in an answer by `delta`: the made-up data is written around one fixed moment. */
export function shiftTimes(value: unknown, delta: number): unknown {
  if (typeof value === 'string') return ISO.test(value) ? new Date(Date.parse(value) + delta).toISOString() : value;
  if (typeof value === 'number') return Number.isInteger(value) && Math.abs(value - NOW_MS) < YEAR ? value + delta : value;
  if (Array.isArray(value)) return value.map((item) => shiftTimes(item, delta));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shiftTimes(item, delta)]));
  return value;
}

// ---------------------------------------------------------------- an Agent server's sign-in through Ops
const SESSION = 'demo-session';
const PERSON = { sub: 'usr_admin', preferred_username: 'admin', roles: ['admin'] };
const SIGNED_IN = { requiresMfa: false, user: { id: 'usr_admin', email: 'admin@example.com', username: 'admin', displayName: 'Admin Operator', roles: ['admin'], permissions: ['*'] } };
const bad = (message: string): MockAnswer => ({ status: 400, json: { error: 'INVALID_REQUEST', message } });

async function linkedSignIn(target: string, form: () => URLSearchParams, now: number): Promise<MockAnswer | undefined> {
  if (target === '/api/iam/oauth/jwks') return { status: 200, json: await publicKeys() };
  if (target === '/api/iam/oauth/userinfo') return { status: 200, json: PERSON };
  if (target === '/api/iam/oauth/logout') return { status: 200, json: { signedOut: true } };
  if (target !== '/api/iam/oauth/token') return undefined;
  const fields = form();
  const access = (audience: string) => signToken({ hive_installation: AGENT_SERVER, sessionId: SESSION, auth_time: now }, audience, now);
  const credential = async (audience: string) => ({ access_token: await access(audience), refresh_token: crypto.randomUUID(), token_type: 'Bearer', expires_in: 900 });
  if (fields.get('grant_type') === 'refresh_token') return { status: 200, json: await credential(fields.get('audience') ?? '') };
  let nonce: unknown;
  try {
    ({ nonce } = JSON.parse(atob((fields.get('code') ?? '').replaceAll('-', '+').replaceAll('_', '/'))) as { nonce: unknown });
  } catch {
    return bad('This sign-in code is not one the demo made.');
  }
  const answer = await credential(`hivexui@${AGENT_SERVER}`);
  return { status: 200, json: { ...answer, id_token: await signIdentity(answer.access_token, { nonce, sid: SESSION }, AGENT_CLIENT, now) } };
}

/**
 * The Ops demo approves sign-in for its own console and for the one Agent server demo, at that
 * demo's exact callback. Anything else is refused, so the page cannot be used to redirect elsewhere.
 */
export function authorizationAllowed(body: unknown, own: string): boolean {
  if (!body || typeof body !== 'object') return false;
  const { clientId, redirectUri } = body as { clientId?: unknown; redirectUri?: unknown };
  if (clientId === AGENT_CLIENT) return redirectUri === AGENTS_ORIGIN + '/auth/callback';
  return typeof clientId === 'string' && /^hivexui-[a-z]+$/.test(clientId) && redirectUri === own + '/auth/callback';
}

// ---------------------------------------------------------------- requests
/** What every change the demo does not keep answers. */
export const SWITCHED_OFF = 'Switched off in this demo. Nothing was changed.';

export interface Backend {
  answer: (url: URL, request: MockRequest & { form: () => URLSearchParams }) => Promise<MockAnswer>;
  /** Requests nothing here answers, for the demo's own tests. */
  readonly unanswered: string[];
}

export function createBackend(edition: DemoEdition, options: { origin: string; clock?: () => number; onChat?: (event: ChatEvent) => void }): Backend {
  const clock = options.clock ?? Date.now;
  const loaded = clock() - NOW_MS;
  const routes: Route[] = [...chatRoutes(() => clock() - loaded, options.onChat ?? (() => {})), ...showcaseRoutes(edition), ...ALL_ROUTES];
  const unanswered: string[] = [];
  let signedOut = false;

  return {
    unanswered,
    async answer(url, request) {
      const target = url.pathname + url.search;
      const now = Math.floor(clock() / 1000);
      if (target === '/runtime.json') return { status: 200, json: demoRuntime(edition) };
      if (edition === 'agents') {
        const linked = await linkedSignIn(target, request.form, now);
        if (linked) return linked;
      } else {
        if (target === '/api/iam/oauth/authorize' && !authorizationAllowed(request.json(), options.origin)) return bad('The demo signs in only to its own two consoles.');
        if (target === '/api/iam/auth/login') {
          signedOut = false;
          return { status: 200, json: SIGNED_IN };
        }
        if (target === '/api/iam/browser/logout') {
          signedOut = true;
          return { status: 200, json: { ok: true, success: true } };
        }
        const identity = await answerIdentity(target, request, { signedOut, now });
        if (identity) return identity;
      }
      const answer = answerFrom(routes, url, request);
      if (!answer) {
        if (request.method !== 'GET' && request.method !== 'HEAD') return { status: 409, json: { error: { code: 'DEMO_SWITCHED_OFF', message: SWITCHED_OFF } } };
        unanswered.push(`${request.method} ${target}`);
        return { status: 404, json: { error: { code: 'NOT_IN_DEMO', message: 'This part is not in the demo.' } } };
      }
      // Fleet times follow the clock, so a node stays "seen a minute ago" however long the page is open.
      const delta = url.pathname.startsWith('/api/magnus/') ? clock() - NOW_MS : loaded;
      return 'json' in answer ? { ...answer, json: shiftTimes(answer.json, delta) } : answer;
    },
  };
}
