// Readiness probes: what HiveXUI can confirm about a setup item by reading what it already reads.
// Each probe uses the product's released browser contract through `quietApiFetch`, so a check never
// opens a verification prompt, and a refusal is an "I can't tell", never an error on the page.
// Nothing here writes anywhere: the Registry records an item only through hive.sh.
import { z } from 'zod';
import { nodeCredentialFleetSummaryResponseSchema, nodeListResponseSchema } from '@contracts/magnus/browser';
import { IamClientsResponseSchema, IamUsersResponseSchema } from '@contracts/oathweave-browser.generated';
import { describeApiError, hiveApiError } from '../../lib/api-error';
import { isDenied } from '../../lib/record-search';
import type { Product } from '../../lib/transport';
import type { ProbeResult } from './checklist';

type Fetch = (path: string, init?: RequestInit) => Promise<Response>;

export interface ProbeContext {
  fetch: Fetch;
  /** Whether HiveXUI presents a product here. A probe of an absent product cannot tell. */
  installed: (product: Product) => boolean;
  /** The Oathweave public clients this HiveXUI signs in with, from runtime.json. */
  clients: readonly string[];
}
type Probe = (context: ProbeContext, signal: AbortSignal) => Promise<ProbeResult>;

async function read<S extends z.ZodType>(send: Fetch, path: string, schema: S, signal: AbortSignal): Promise<z.output<S>> {
  const response = await send(path, { signal, headers: { Accept: 'application/json' } });
  if (!response.ok) throw await hiveApiError(response, { fallback: 'The check could not be completed' });
  const parsed = schema.safeParse(await response.json().catch(() => undefined));
  if (!parsed.success) throw new Error('The product answered in a shape this check does not know');
  return parsed.data;
}

const list = (names: readonly string[]): string => names.join(', ');

const NODE_KEY_REASONS = {
  SERVER_KEY_UNAVAILABLE: 'Magnus could not read its server signing key.',
  NODES_WITHOUT_KEY: 'No node key is registered. Review enrollment for this node.',
  NODES_REVOKED: 'The node has no active key. Review its revocation before enrolling again.',
  NODES_NOT_SIGNING_EVIDENCE: 'The enrolled agent has not reported signed evidence.',
  AGENTS_NEED_UPGRADE: 'The Magnus host agent needs an update.',
  RECENT_SHARED_SECRET_USE: 'The node used the shared credential recently.',
  PENDING_BINDINGS: 'A key binding is awaiting review in Magnus > Nodes.',
} as const;

const nodeKeys: Probe = async (context, signal) => {
  if (!context.installed('magnus')) return { state: 'unknown', detail: 'Magnus is unavailable in this console.' };
  const { data } = await read(context.fetch, '/api/magnus/node-credentials/summary', nodeCredentialFleetSummaryResponseSchema, signal);
  if (data.enforceReady && data.blockers.length === 0) return { state: 'done', detail: 'Magnus reports no node-key blockers.' };
  if (!data.blockers.length) return { state: 'unknown', detail: 'Magnus reports the fleet is unready without naming a blocker.' };
  const findings = data.blockers.flatMap(({ code, count, nodes }) => {
    const reason = NODE_KEY_REASONS[code];
    const named = nodes.map(({ id, name }) => `${name} (${id}) — ${reason}`);
    if (!named.length) return code === 'SERVER_KEY_UNAVAILABLE'
      ? [reason]
      : [`Magnus reported ${count} affected nodes without names. ${reason}`];
    if (count > named.length) named.push(`Magnus omitted ${count - named.length} more node names for this finding. ${reason}`);
    return named;
  });
  return { state: 'not-done', detail: 'Review the reported credential problems in Magnus.', findings };
};

// The fields used by the Ardent Installations screen, projected for the
// checklist so unrelated profile and command details do not affect this check.
const ardentInventory = z.object({
  success: z.literal(true),
  data: z.array(z.object({
    nodeId: z.string().min(1), nodeName: z.string(),
    reachable: z.boolean(), installed: z.boolean(), version: z.string().nullable(),
    stagedPackage: z.object({ version: z.string() }).nullish(),
    stagedPackageError: z.string().nullish(),
  })),
});

const ardentPackages: Probe = async (context, signal) => {
  if (!context.installed('magnus')) return { state: 'unknown', detail: 'Magnus is unavailable in this console.' };
  const { data } = await read(context.fetch, '/api/magnus/ardent/installations', ardentInventory, signal);
  const findings = data.flatMap((node) => {
    const name = `${node.nodeName || node.nodeId} (${node.nodeId})`;
    if (!node.reachable) return [`${name} — Magnus could not reach the node to verify Ardent.`];
    if (!node.installed && node.version === null) return [];
    if (node.stagedPackageError) return [`${name} — the staged Ardent package failed verification.`];
    const staged = node.stagedPackage?.version;
    if (!staged) return [`${name} — its Magnus agent has no verified staged Ardent package.`];
    if (staged !== node.version) return [`${name} — installed Ardent ${node.version ?? 'unknown'}, staged ${staged}.`];
    return [];
  });
  return findings.length
    ? { state: 'not-done', detail: 'Open Magnus > Ardent > Installations to review the affected nodes.', findings }
    : { state: 'done', detail: 'All reported Ardent installations match their staged packages.' };
};

/**
 * `magnus.agent`: a Magnus node reports a running agent. The Registry's installation record and
 * Magnus's node list share no host name or address the browser may see, so HiveXUI cannot tell
 * which node is the Magnus host. An online node alone is only partial evidence.
 */
const magnusAgent: Probe = async (context, signal) => {
  if (!context.installed('magnus')) return { state: 'unknown', detail: 'Magnus is not part of this UI, so it cannot be checked here.' };
  for (let page = 1; ; page++) {
    signal.throwIfAborted();
    const answer = await read(context.fetch, `/api/magnus/nodes?page=${page}&pageSize=100`, nodeListResponseSchema, signal);
    if (answer.meta.page !== page) throw new Error('Magnus returned the wrong node page');
    const names = answer.data.filter((node) => node.status === 'ONLINE' && node.agent?.status === 'RUNNING').map((node) => node.name);
    if (names.length > 0) return {
      state: 'partial',
      detail: `${names.length === 1 ? `${names[0]} reports` : `${names.length} nodes report`} a running agent. The UI cannot tell which node is the Magnus host, so run ./hive.sh magnus-agent status on Ops to verify.`,
    };
    if (!answer.meta.hasMore) return {
      state: 'not-done',
      detail: answer.meta.total === 0 ? 'Magnus has no enrolled node yet.' : 'No online Magnus node reports a running agent yet.',
    };
  }
};

/** `oathweave.console-client`: every Oathweave client HiveXUI signs in with exists and is active. */
const consoleClients: Probe = async (context, signal) => {
  if (context.clients.length === 0) return { state: 'unknown', detail: 'This UI does not sign in through Oathweave clients, so there is nothing to check.' };
  if (!context.installed('oathweave')) return { state: 'unknown', detail: 'Oathweave is not part of this UI, so it cannot be checked here.' };
  const { clients } = await read(context.fetch, '/api/iam/clients', IamClientsResponseSchema, signal);
  const active = new Set(clients.filter((client) => client.active).map((client) => client.id));
  const missing = context.clients.filter((id) => !active.has(id));
  if (missing.length > 0) return { state: 'not-done', detail: `Oathweave has no active ${missing.length === 1 ? 'client' : 'clients'} ${list(missing)}.` };
  return { state: 'partial', detail: 'All browser clients are active. Run ./hive.sh post-upgrade to verify their configuration and grants.' };
};

/** Oathweave roles that make an account an administrator of the installation. */
const ADMINISTRATOR_ROLES = new Set(['SUPER_ADMIN', 'SUITE_ADMIN', 'ADMIN']);
const LISTED = 100;

/**
 * `iam.first-admin`: an active administrator other than the initial operator exists. Fresh setup
 * creates the initial operator as Oathweave's first account, so it is the oldest one. Oathweave
 * lists accounts newest first: when they do not all fit in one page, the page holds only accounts
 * newer than the initial operator.
 */
const firstAdmin: Probe = async (context, signal) => {
  if (!context.installed('oathweave')) return { state: 'unknown', detail: 'Oathweave is not part of this UI, so it cannot be checked here.' };
  const { users, total } = await read(context.fetch, `/api/iam/users?limit=${LISTED}`, IamUsersResponseSchema, signal);
  // On a tie the later entry wins: in a newest-first list, it is the older account.
  const initial =
    total <= users.length
      ? users.reduce<(typeof users)[number] | undefined>((oldest, user) => (!oldest || Date.parse(user.createdAt) <= Date.parse(oldest.createdAt) ? user : oldest), undefined)
      : undefined;
  const administrators = users.filter((user) => user.active && user.roles.some((assignment) => ADMINISTRATOR_ROLES.has(assignment.role.name.toUpperCase())));
  const own = administrators.filter((user) => user.id !== initial?.id);
  if (own.length > 0) {
    const names = own.map((user) => user.username);
    return { state: 'done', detail: `${list(names.slice(0, 3))}${names.length > 3 ? ` and ${names.length - 3} more` : ''} ${names.length === 1 ? 'is an administrator' : 'are administrators'} besides the initial operator.` };
  }
  return { state: 'not-done', detail: initial ? `Only the initial operator, ${initial.username}, is an administrator.` : 'No administrator account besides the initial operator was found.' };
};

/** The probes by `check` name. A check this table does not know is not run. */
export const PROBES: Readonly<Record<string, Probe>> = {
  'magnus.agent': magnusAgent,
  'magnus.node-keys': nodeKeys,
  'magnus.ardent-packages': ardentPackages,
  'oathweave.console-client': consoleClients,
  'iam.first-admin': firstAdmin,
};
export const knownCheck = (check: string | undefined): check is string => !!check && Object.hasOwn(PROBES, check);

// These IDs predate the explicit check fields and can still be in Registry.
export function setupCheck(item: { id: string; check?: string | undefined }): string | undefined {
  if (knownCheck(item.check)) return item.check;
  if (item.check) return undefined;
  if (item.id === 'magnus-node-keys') return 'magnus.node-keys';
  if (item.id === 'ardent-packages-updated') return 'magnus.ardent-packages';
  return undefined;
}

/** Runs one probe. Never rejects: a refusal or a failure is an answer that it cannot tell. */
export async function runProbe(check: string, context: ProbeContext, signal: AbortSignal): Promise<ProbeResult> {
  try {
    return await PROBES[check]!(context, signal);
  } catch (error) {
    if (isDenied(error)) return { state: 'unknown', detail: 'Your account cannot read what this check needs.' };
    return { state: 'unknown', detail: `The check could not be completed: ${describeApiError(error)}` };
  }
}
