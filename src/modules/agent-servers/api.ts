import { z } from 'zod';
import { failureMeta, HiveApiError, readApiFailure, readJsonAnswer } from '@lib/api-error';
import { apiFetch } from '@lib/transport';

const serverId = z.string().regex(/^(?!.*--)[a-z](?:[a-z0-9-]{0,46}[a-z0-9])?$/);
const fingerprint = z.string().regex(/^[a-f0-9]{4}(?::[a-f0-9]{4}){3}$/);
const origin = z.url().refine(value => new URL(value).protocol === 'https:' && new URL(value).origin === value);
const agentServer = z.object({
  id: serverId, origin, status: z.enum(['pending', 'active', 'suspended', 'revoked', 'left']),
  products: z.array(z.string().regex(/^[a-z][a-z0-9-]{0,47}$/)).max(32),
  keyFingerprint: fingerprint,
});

export type AgentServer = z.infer<typeof agentServer>;
export type LinkAction = 'approve' | 'suspend' | 'resume' | 'revoke';
const pageSchema = z.object({ data: z.array(agentServer).max(100), nextCursor: serverId.nullable() });
const joinToken = z.object({ token: z.string().regex(/^hjt_[A-Za-z0-9_.-]{1,512}$/), expiresAt: z.iso.datetime() });
export type JoinToken = z.infer<typeof joinToken>;
const API = '/api/iam/installations';

async function send(path: string, options: RequestInit = {}): Promise<Response> {
  const response = await apiFetch(API + path, options);
  if (!response.ok) {
    const failure = await readApiFailure(response, { fallback: status => `Oathweave returned HTTP ${status}` });
    throw new HiveApiError(response.status, failure.message, failureMeta(failure));
  }
  return response;
}

async function call<Result>(path: string, schema: z.ZodType<Result>, options: RequestInit = {}): Promise<Result> {
  return schema.parse(await readJsonAnswer(await send(path, options), 'Oathweave', options.method === 'POST'));
}

export async function listAgentServers(signal: AbortSignal): Promise<AgentServer[]> {
  const entries = new Map<string, AgentServer>();
  let cursor: string | null = null;
  do {
    const page: z.infer<typeof pageSchema> = await call(cursor ? '?cursor=' + encodeURIComponent(cursor) : '', pageSchema, { signal });
    for (const entry of page.data) {
      if (entries.has(entry.id) || (cursor && entry.id <= cursor)) throw new Error('Oathweave repeated an Agent server');
      entries.set(entry.id, entry);
    }
    if (page.nextCursor && (!entries.has(page.nextCursor) || (cursor && page.nextCursor <= cursor)))
      throw new Error('Oathweave returned an invalid Agent server cursor');
    cursor = page.nextCursor;
  } while (cursor);
  return [...entries.values()];
}

function post(body: object): RequestInit {
  return { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) };
}

export const createJoinToken = () => call('/join-tokens', joinToken, post({}));

export function changeAgentServer(server: AgentServer, action: LinkAction, approval: string) {
  const id = serverId.parse(server.id);
  return call(`/${id}/${action}`, agentServer, post(action === 'approve' ? { keyFingerprint: fingerprint.parse(approval) } : {}));
}

const roleKey = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const assignment = z.object({ userId: roleKey, roleId: roleKey });
export type Assignment = z.infer<typeof assignment>;
const mode = z.enum(['explicit', 'tenant-wide']);
export type AccessMode = z.infer<typeof mode>;
export async function saveAccessMode(server: AgentServer, accessMode: AccessMode) {
  const answer = await send(`/${serverId.parse(server.id)}/access-mode`, {
    ...post({ accessMode: mode.parse(accessMode) }), method: 'PUT',
  });
  if (answer.status !== 204) throw new Error('Oathweave did not confirm the access mode');
}

const accessPage = z.object({
  accessMode: mode,
  assignments: z.array(assignment).max(100),
  nextCursor: z.string().regex(/^[A-Za-z0-9_-]{1,128}:[A-Za-z0-9_-]{1,128}$/).nullable(),
});

export function readAgentAccess(server: AgentServer, cursor: string | null, signal: AbortSignal) {
  const query = cursor ? '?cursor=' + encodeURIComponent(cursor) : '';
  return call(`/${serverId.parse(server.id)}/roles${query}`, accessPage, { signal });
}

export async function saveAgentRole(server: AgentServer, requested: Assignment, remove = false): Promise<void> {
  const { userId, roleId } = assignment.parse(requested);
  const roles = `/${serverId.parse(server.id)}/roles`;
  const answer = remove
    ? await send(`${roles}/${userId}/${roleId}`, { method: 'DELETE' })
    : await send(roles, { ...post({ userId, roleId }), method: 'PUT' });
  if (answer.status !== 204) throw new Error('Oathweave did not confirm the role change');
}

// The current operator's grant is independent of the subject being inspected.
export async function operatorAccess(server: AgentServer, signal: AbortSignal) {
  return (await call('/' + serverId.parse(server.id) + '/access',
    z.object({ id: z.literal(server.id), permissions: z.array(z.string()) }), { signal })).permissions;
}
