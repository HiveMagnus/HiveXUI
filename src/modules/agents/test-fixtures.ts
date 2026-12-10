// What the Agent 360 tests read: an agent, one record of each kind, and sources that answer for
// every product.
import { HiveApiError } from '../../lib/api-error';
import type { Product } from '../../lib/transport';
import type { AgentIdentity, AgentSources, FleetTarget, FusionCase, MemoryRecord, ProjectSummary, Trace } from './api';
import { parseAgentRef } from './paths';
import { summary } from '../studio/test-fixtures';

export const AGENT = parseAgentRef('node-1~lead')!;
export const T1 = '2026-11-10T14:30:00.000Z';

export const identity = (overrides: Partial<AgentIdentity> = {}): AgentIdentity => ({
  agentRef: 'node-1~lead', nodeId: 'node-1', profile: 'lead', runtime: 'ardent', actorId: 'ardent-lead', workspaceId: 'ardent-agents',
  oathweaveSubject: null, emberpathClientKeyId: null, ...overrides,
});
export const memory = (id: string, agentId = 'ardent-lead'): MemoryRecord => ({
  agent_id: agentId, confidence: 0.9, confidence_provenance: [], content: `Remembered fact ${id}`, corroborated_by: [], created_at: T1, deleted_at: null,
  effective_confidence: null, endorsed_by: [], endorsements: 0, expires_at: null, id, importance: 0.5, metadata: {}, observed_at: null, opposed_by: [],
  redaction_policy: 'none', relationships: [], retention_class: 'standard', sanitization_warnings: null, scope: 'private', sensitivity: 'internal',
  session_id: null, source: 'conversation', superseded_at: null, superseded_by: null, supersedes: null, tags: [], type: 'semantic', updated_at: T1,
  valid_from: null, valid_to: null, workspace_id: 'ardent-agents',
});
export const project = (name: string): ProjectSummary => summary({ name, team: { revision: 1, role_count: 3, bound_count: 2 } });
export const fusionCase = (id: string, title: string): FusionCase => ({
  id, title, severity: 'high', status: 'open', confidence: 0.82, summary: '', firstSeenAt: T1, lastSeenAt: T1, recommendedInvestigation: [], evidenceSteps: [],
});
export const trace = (id: string): Trace => ({
  id, requestId: `req-${id}`, method: 'POST', path: '/v1/chat/completions', endpointKind: 'chat', routeKey: 'default', statusCode: 200, outcome: 'success',
  estimatedUsage: false, providerId: null, providerKind: null, providerModel: 'model-large', clientApiKeyId: null, decisionJson: '{}', requestHeadersJson: null,
  responseHeadersJson: null, requestMetaJson: null, responseMetaJson: null, usageJson: null, retentionJson: null, requestBodyPath: null, responseBodyPath: null,
  reasoningBodyPath: null, startedAt: T1, endedAt: T1, durationMs: 840, createdAt: T1,
});
export const target = (name: string, agentRefs?: string[]): FleetTarget => ({ name, host: `${name}.example.internal`, username: 'deploy', enabled: true, magnusNodeId: 'node-1', ...(agentRefs ? { agentRefs } : {}) });

export const forbidden = () => new HiveApiError(403, 'Missing permission');
export const notFound = () => new HiveApiError(404, 'Agent not found');

/** Every product installed, every answer present; a test replaces what it is about. */
export function sources(overrides: Partial<AgentSources> = {}, missing: readonly Product[] = []): AgentSources {
  return {
    installed: (product) => !missing.includes(product),
    role: async () => 'ADMIN',
    identity: async () => identity(),
    node: async () => ({
      id: 'node-1', name: 'Node One', hostname: 'node-1.example.internal', ipAddress: '192.0.2.10', port: 4000, status: 'ONLINE', os: 'linux', arch: 'x64',
      tags: '[]', metadata: '{}', roleId: null, lastHeartbeatAt: T1, createdAt: T1, updatedAt: T1, agent: null, role: null, upgradeReadiness: null,
    }),
    ardentProfile: async () => ({ id: 'lead', name: 'lead', backend: 'llamacpp', apiPort: 8100, running: true, a2aEnabled: false, channels: { web: true }, error: null }),
    hermesProfile: async () => null,
    memories: async () => ({ supported: true, data: { memories: [memory('m1'), memory('m2')], total: 2 } }),
    memoryStats: async () => null,
    projects: async () => ({ supported: true, data: [project('Sunken Archive')] }),
    cases: async () => ({ supported: true, data: [fusionCase('case-1', 'Repeated sign-in failures')] }),
    traces: async () => ({ supported: true, data: { traces: [trace('tr_1')], nextCursor: null } }),
    executions: async () => [],
    skillTargets: async () => ({ supported: true, data: [target('target-a', ['node-1~lead']), target('target-b')] }),
    profileSkills: async () => [{ name: 'summarize', description: 'Condense documents', hash: '', enabled: true }],
    ...overrides,
  };
}
