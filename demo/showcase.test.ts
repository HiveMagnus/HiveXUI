// Every made-up answer must be one the console would accept from the real product: each is parsed
// here with the schema the console reads it with, so a wrong shape fails now and not as an error
// panel in the published demo.
import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import * as registry from '@contracts/hive-registry/browser';
import { registryAgentServerListSchema, registryInventorySchema } from '@contracts/hive-registry/inventory';
import * as hivemem from '@contracts/hivemem.generated';
import * as magnus from '@contracts/magnus/browser';
import * as iam from '@contracts/oathweave-browser.generated';
import { listMessagesResponseSchema, projectHiveMemServersResponseSchema } from '@contracts/ardentstudio.generated';
import { findingSchema, recommendationSchema } from '@contracts/embermend.generated';
import { codexInstallationsResponseSchema } from '@magnus/pages/agents/codex/schemas';
import { hermesEffectiveStateResponseSchema } from '@magnus/pages/agents/hermes-drift/schemas';
import { topologyResponseSchema } from '@magnus/pages/fleet/fleet-map/schemas';
import { categoryListResponseSchema } from '@magnus/pages/provisioning/library/schemas';
import { UpdateStatusSchema } from '../src/modules/skills/api';
import { runtimeSchema } from '../src/lib/runtime';
import { authorizationAllowed, createBackend, demoRuntime, shiftTimes } from './backend';
import { NOW_MS } from './handlers';
import { AGENT_CLIENT, AGENTS_ORIGIN } from './origins';

const ORIGIN = 'https://demo.example.com';
const ask = async (edition: 'ops' | 'agents', path: string, method = 'GET', body?: unknown, backend = createBackend(edition, { origin: ORIGIN })) => {
  const answer = await backend.answer(new URL(path, ORIGIN), { method, json: () => body ?? null, form: () => new URLSearchParams() });
  return { status: answer.status, json: 'json' in answer ? answer.json : undefined, unanswered: backend.unanswered };
};

const CONTRACTS: Array<[edition: 'ops' | 'agents', path: string, schema: z.ZodType]> = [
  ['ops', '/api/magnus/console/session', magnus.consoleSessionResponseSchema],
  ['ops', '/api/magnus/stats/overview', magnus.statsOverviewResponseSchema],
  ['ops', '/api/magnus/assistant/insights', magnus.aiInsightsResponseSchema],
  ['ops', '/api/magnus/nodes?page=1&pageSize=100', magnus.nodeListResponseSchema],
  ['ops', '/api/magnus/nodes/node-9', magnus.nodeDetailResponseSchema],
  ['ops', '/api/magnus/nodes/node-9/health', magnus.nodeHealthResponseSchema],
  ['ops', '/api/magnus/nodes/node-9/credentials', magnus.nodeCredentialsResponseSchema],
  ['ops', '/api/magnus/nodes/system-updates/summary', magnus.systemUpdatesSummaryResponseSchema],
  ['ops', '/api/magnus/nodes/tailscale/summary', magnus.tailscaleSummaryResponseSchema],
  ['ops', '/api/magnus/nodes/node-9/health/timeseries?metric=memory&period=1h', magnus.nodeHealthTimeseriesResponseSchema],
  ['ops', '/api/magnus/nodes/node-9/health/history?limit=100', magnus.nodeHealthHistoryResponseSchema],
  ['ops', '/api/magnus/assistant/conversations?type=heartbeat&status=all&pageSize=1', magnus.conversationListResponseSchema],
  ['ops', '/api/magnus/hermes/installations', magnus.hermesInstallationsResponseSchema],
  ['ops', '/api/magnus/anomalies/event/anm-1/correlation', magnus.anomalyCorrelationResponseSchema],
  ['ops', '/api/ardentstudio/v1/projects/hivemem-servers', projectHiveMemServersResponseSchema],
  ['ops', '/api/ardentstudio/v1/conversations/any/messages?after=0', listMessagesResponseSchema],
  ['ops', '/api/iam/health', iam.IamHealthResponseSchema],
  ['ops', '/api/magnus/topology', topologyResponseSchema],
  ['ops', '/api/magnus/ops/dependency-health', magnus.dependencyHealthResponseSchema],
  ['ops', '/api/magnus/ops/timeline?limit=120', magnus.timelineResponseSchema],
  ['ops', '/api/magnus/commands?status=RUNNING&pageSize=50', magnus.commandsListResponseSchema],
  ['ops', '/api/magnus/ops/applications', magnus.applicationListResponseSchema],
  ['ops', '/api/magnus/ops/maintenance', magnus.maintenanceListResponseSchema],
  ['ops', '/api/magnus/ops/capacity-advice', magnus.capacityAdviceResponseSchema],
  ['ops', '/api/magnus/ops/readiness', magnus.fleetReadinessResponseSchema],
  ['ops', '/api/magnus/ops/incident-summary?hours=24', magnus.incidentSummaryResponseSchema],
  ['ops', '/api/magnus/anomalies/summary', magnus.anomalySummaryResponseSchema],
  ['ops', '/api/magnus/anomalies?resolved=false&pageSize=100', magnus.anomalyListResponseSchema],
  ['ops', '/api/magnus/remediation/rules', magnus.remediationRuleListResponseSchema],
  ['ops', '/api/magnus/remediation/executions?pageSize=50', magnus.remediationExecutionListResponseSchema],
  ['ops', '/api/magnus/notifications?pageSize=20', magnus.notificationListResponseSchema],
  ['ops', '/api/magnus/notifications/preferences', magnus.notificationPreferencesResponseSchema],
  ['ops', '/api/magnus/cron', magnus.cronListResponseSchema],
  ['ops', '/api/magnus/skills', magnus.skillListResponseSchema],
  ['ops', '/api/magnus/rollouts', magnus.rolloutListResponseSchema],
  ['ops', '/api/magnus/rollouts/rollout-1', magnus.rolloutDetailResponseSchema],
  ['ops', '/api/magnus/audit/days', magnus.auditDaysResponseSchema],
  ['ops', '/api/magnus/audit?pageSize=200&page=1', magnus.auditListResponseSchema],
  ['ops', '/api/magnus/webhooks', magnus.webhookListResponseSchema],
  ['ops', '/api/magnus/roles', magnus.roleListResponseSchema],
  ['ops', '/api/magnus/library/categories', categoryListResponseSchema],
  ['ops', '/api/magnus/library/files?pageSize=100', magnus.libraryFilesListResponseSchema],
  ['ops', '/api/magnus/library/files/lib-1', magnus.libraryFileResponseSchema],
  ['ops', '/api/magnus/ops/hermes-effective-state', hermesEffectiveStateResponseSchema],
  ['ops', '/api/magnus/hermes-registry/held-captures', magnus.heldCapturesResponseSchema],
  ['ops', '/api/magnus/codex/installations', codexInstallationsResponseSchema],
  ['ops', '/api/magnus/node-credentials/summary', magnus.nodeCredentialFleetSummaryResponseSchema],
  ['ops', '/api/iam/audit/stats', iam.IamAuditStatsSchema],
  ['ops', '/api/iam/audit?limit=50', iam.IamAuditResponseSchema],
  ['ops', '/api/iam/sessions', iam.IamSessionsResponseSchema],
  ['ops', '/api/iam/service-accounts', iam.IamServiceAccountsResponseSchema],
  ['ops', '/api/iam/clients', iam.IamClientsResponseSchema],
  ['ops', '/api/iam/system-users', iam.IamSystemUsersResponseSchema],
  ['ops', '/api/iam/password-policy', iam.IamPasswordPolicyResponseSchema],
  ['ops', '/api/embermend/api/v1/recommendations', recommendationSchema.array()],
  ['ops', '/api/registry/v1/installation', registry.registryInstallationSchema],
  ['ops', '/api/registry/v1/products?installed=true', registry.registryProductListSchema],
  ['ops', '/api/registry/v1/products/hive-registry', registry.registryProductSchema],
  ['ops', '/api/registry/v1/products/magnus/connection', registry.registryConnectionSchema],
  ['ops', '/api/registry/v1/inventory', registryInventorySchema],
  ['ops', '/api/registry/v1/agent-servers', registryAgentServerListSchema],
  ['ops', '/api/registry/v1/agent-servers/agents-east/inventory', registryInventorySchema],
  ['agents', '/api/memory/stats', hivemem.MemoryStatsSchema],
  ['agents', '/api/memory/queue/status?limit=8', hivemem.MemoryQueueStatusSchema],
  ['agents', '/api/memory/memories/browse?limit=12&workspace_id=*', hivemem.MemoryBrowseResponseSchema],
  ['agents', '/api/memory/sessions?limit=8&workspace_id=*', hivemem.SessionSchema.array()],
  ['agents', '/api/memory/agents', hivemem.MemoryAgentSchema.array()],
  ['agents', '/api/memory/graph/entities?limit=12&workspace_id=*', hivemem.GraphNodeSchema.array()],
  ['agents', '/api/skills/admin/updates', UpdateStatusSchema],
];

describe('the demo installation', () => {
  it.each(CONTRACTS)('%s %s matches the contract', async (edition, path, schema) => {
    const { status, json } = await ask(edition, path);
    expect(status).toBe(200);
    expect(schema.safeParse(json).error?.issues).toBeUndefined();
  });
  it('holds a finding the contract accepts', async () => {
    const { json } = await ask('ops', '/api/embermend/api/v1/findings?occurrences=page');
    expect(() => findingSchema.parse((json as Array<{ finding: unknown }>)[0]!.finding)).not.toThrow();
  });
  it.each(['ops', 'agents'] as const)('starts the %s edition with a runtime it accepts', (edition) => {
    expect(runtimeSchema.safeParse(demoRuntime(edition)).error?.issues).toBeUndefined();
  });
});

describe('the demo backend', () => {
  it('says a change is switched off, and records a read it cannot answer', async () => {
    const changed = await ask('ops', '/api/magnus/nodes/node-1', 'DELETE');
    expect(changed).toMatchObject({ status: 409, json: { error: { message: 'Switched off in this demo. Nothing was changed.' } }, unanswered: [] });
    expect(await ask('ops', '/api/magnus/no-such-page')).toMatchObject({ status: 404, unanswered: ['GET /api/magnus/no-such-page'] });
  });

  // The published Ops demo must never send a visitor to an address someone else chose.
  it('approves sign-in only for its own console and the Agent server demo, at their exact callbacks', async () => {
    const callback = AGENTS_ORIGIN + '/auth/callback';
    expect(authorizationAllowed({ clientId: AGENT_CLIENT, redirectUri: callback }, ORIGIN)).toBe(true);
    expect(authorizationAllowed({ clientId: 'hivexui-magnus', redirectUri: ORIGIN + '/auth/callback' }, ORIGIN)).toBe(true);
    for (const body of [
      null,
      { clientId: AGENT_CLIENT, redirectUri: 'https://elsewhere.example.net/auth/callback' },
      { clientId: AGENT_CLIENT, redirectUri: callback + '/../x' },
      { clientId: AGENT_CLIENT, redirectUri: callback + '?next=https://elsewhere.example.net' },
      { clientId: 'hivexui-agents--other', redirectUri: callback },
      { clientId: 'hivexui-magnus', redirectUri: 'https://elsewhere.example.net/auth/callback' },
      { clientId: 'another-application', redirectUri: ORIGIN + '/auth/callback' },
    ]) expect(authorizationAllowed(body, ORIGIN)).toBe(false);
    const refused = await ask('ops', '/api/iam/oauth/authorize', 'POST', { clientId: AGENT_CLIENT, redirectUri: 'https://elsewhere.example.net/auth/callback' });
    expect(refused.status).toBe(400);
  });

  it('moves times to the present and leaves other numbers alone', () => {
    const day = 86_400_000;
    expect(shiftTimes({ at: '2026-11-12T12:00:00.000Z', ms: NOW_MS, bytes: 32 * 1024 ** 3, name: 'node-1', list: [1, null] }, day))
      .toEqual({ at: '2026-11-13T12:00:00.000Z', ms: NOW_MS + day, bytes: 32 * 1024 ** 3, name: 'node-1', list: [1, null] });
  });

  it('keeps what a visitor writes in chat, and the agent answers once', async () => {
    const events: unknown[] = [];
    const backend = createBackend('agents', { origin: ORIGIN, onChat: (event) => events.push(event) });
    const channel = 'chan00000000000000000000001';
    const posts = async () => ((await ask('agents', `/api/chat/api/v4/channels/${channel}/posts`, 'GET', undefined, backend)).json as { order: string[]; posts: Record<string, { message: string }> });
    const before = (await posts()).order.length;
    await ask('agents', '/api/chat/api/v4/posts', 'POST', { channel_id: channel, message: 'Hello' }, backend);
    const after = await posts();
    expect(after.posts[after.order[0]!]!.message).toBe('Hello');
    await expect.poll(() => events.length, { timeout: 3000 }).toBe(1);
    expect((await posts()).order).toHaveLength(before + 2);
  });
});
