// The demo's installation: one Ops server and one Agent server looking after twelve hosts, with one
// host offline and one short of memory, so every page has something to show. These answers come
// before the test fixtures in handlers.ts, which hold refusals and broken records on purpose.
// demo/showcase.test.ts checks each answer against the schema the console reads it with.
import { NOW_MS, type MockRequest, type Route } from './handlers';
import { AGENT_CLIENT, AGENT_SERVER, AGENTS_ORIGIN } from './origins';

const ago = (minutes: number) => new Date(NOW_MS - minutes * 60_000).toISOString();
const DAY = 60 * 24;
const ok = (data: unknown) => ({ success: true, data });

// ---------------------------------------------------------------- hosts
const LOW_MEMORY = 'node-9';
const OFFLINE = 'node-12';
const GB = 1024 ** 3;
export const NODES = Array.from({ length: 12 }, (_, i) => {
  const id = `node-${i + 1}`;
  const east = i < 6;
  const status = id === OFFLINE ? 'OFFLINE' : 'ONLINE';
  const seen = status === 'OFFLINE' ? ago(95) : ago(1);
  const memory = id === LOW_MEMORY ? 91 : 34 + ((i * 13) % 31);
  return {
    id, name: id, hostname: `${id}.example.internal`, ipAddress: east ? `192.0.2.${11 + i}` : `198.51.100.${11 + i}`, port: 4000, status, os: 'linux', arch: i % 4 === 3 ? 'arm64' : 'x64',
    tags: JSON.stringify(i < 4 ? ['agents'] : i < 8 ? ['storage'] : ['edge']), metadata: '{}', roleId: i < 4 ? 'role-agents' : null, lastHeartbeatAt: seen, createdAt: ago(DAY * 40), updatedAt: seen,
    agent: { id: `ag-${i + 1}`, nodeId: id, version: '4.7.0', status: status === 'OFFLINE' ? 'STOPPED' : 'RUNNING', pid: 4100 + i, startedAt: ago(DAY * 3), lastCheckIn: seen, capabilities: '{}' },
    role: i < 4 ? { id: 'role-agents', name: 'agent-host' } : null, upgradeReadiness: null,
    nodeCredential: { state: 'active', origin: 'ENROLLMENT_TOKEN', boundAt: ago(DAY * 30), lastUsedAt: seen, keyFingerprint: String(i + 10).repeat(8), evidenceSigning: true, legacyUse: null },
    health: {
      timestamp: seen, cpuUsagePercent: id === LOW_MEMORY ? 71.5 : 8 + ((i * 17) % 43), cpuCores: i % 4 === 3 ? 4 : 8, memoryTotalBytes: 32 * GB, memoryUsedBytes: Math.round(32 * GB * memory / 100), memoryPercent: memory,
      swapTotalBytes: 4 * GB, swapUsedBytes: id === LOW_MEMORY ? 3 * GB : 0, disks: JSON.stringify([{ mountPoint: '/', filesystem: 'ext4', totalBytes: 480 * GB, usedBytes: (90 + i * 21) * GB, freeBytes: (390 - i * 21) * GB, usagePercent: Math.round((90 + i * 21) / 4.8) }]),
    },
  };
});
type Node = (typeof NODES)[number];
const nodeName = (id: string) => ({ name: id, hostname: `${id}.example.internal` });
const listNodes = (_match: RegExpMatchArray, url: URL) => {
  const query = (url.searchParams.get('query') ?? '').toLowerCase();
  const status = url.searchParams.get('status');
  const found = NODES.filter((node) => (!query || node.hostname.includes(query)) && (!status || node.status === status));
  const pageSize = Number(url.searchParams.get('pageSize') ?? 50);
  return { success: true, data: found.slice(0, pageSize), meta: { total: found.length, page: 1, pageSize, hasMore: false } };
};
const findNode = (id: string | undefined): Node | undefined => NODES.find((node) => node.id === id);
const missing = { __status: 404, body: { success: false, error: { code: 'NOT_FOUND', message: 'Not found' } } };

const COMMANDS = ([
  ['uptime', 'COMPLETED', 'node-3', 2], ['df -h', 'COMPLETED', 'node-7', 6], ['free -m', 'COMPLETED', LOW_MEMORY, 11], ['uname -r', 'RUNNING', 'node-11', 1],
  ['lsblk', 'COMPLETED', 'node-5', 19], ['systemctl status magnus-agent', 'FAILED', OFFLINE, 33],
] as const).map(([command, status, nodeId, minutes], i) => {
  const [name, ...args] = command.split(' ');
  return {
    id: `cmd-${i + 1}`, nodeId, command: name!, args: JSON.stringify(args), workingDirectory: null, timeoutSeconds: 30, status, riskLevel: 'low', idempotencyKey: `demo-${i + 1}`, correlationId: null, createdBy: 'admin', approvedBy: null,
    executionDeadline: null, coordinationJson: null, createdAt: ago(minutes), startedAt: ago(minutes), completedAt: status === 'RUNNING' ? null : ago(minutes), node: { id: nodeId, ...nodeName(nodeId) },
    result: status === 'RUNNING' ? null : { exitCode: status === 'FAILED' ? 1 : 0, durationMs: 40 + i * 13 },
  };
});
const commandText = (command: (typeof COMMANDS)[number]) => [command.command, ...(JSON.parse(command.args) as string[])].join(' ');
const AUDIT = ([
  ['command.dispatch', 'command', 'cmd-1', 2], ['cron.update', 'cron', 'cron-1', 14], ['node.label', 'node', LOW_MEMORY, 27], ['skill.approve', 'skill', 'log-digest', 48],
  ['command.dispatch', 'command', 'cmd-5', 19], ['rollout.complete', 'rollout', 'rollout-1', 95], ['ardent.profile.restart', 'profile', 'node-1~lead', 140],
] as const).map(([action, targetType, targetId, minutes], i) => ({ id: `audit-${i + 1}`, action, actorId: 'admin', actorType: 'user', targetType, targetId, timestamp: ago(minutes), verificationState: 'verified', chainVersion: 2 }));
const CODEX = { status: 'ready', generatedAt: ago(4), refreshedAt: ago(4), ageMs: 240_000, scanIntervalMs: 900_000, scanInProgress: false, managedNodes: 12, installations: 1, authenticatedWithChatgptOauth: 1, updatesAvailable: 0, needsLogin: 0, currentRelease: null, nodes: [] };
const anomaly = (id: string, nodeId: string, metric: string, value: number, severity: string, minutes: number) => ({
  id, nodeId, healthSnapshotId: null, metric, value, zScore: 3.4, mean: 48, stdDev: 12.5, severity, resolved: false, resolvedAt: null, firstSeenAt: ago(minutes), lastSeenAt: ago(2), occurrenceCount: 9, createdAt: ago(minutes), node: nodeName(nodeId),
});
const ANOMALIES = [anomaly('anm-1', LOW_MEMORY, 'memory', 91, 'critical', 124), anomaly('anm-2', LOW_MEMORY, 'swap', 75, 'warning', 96), anomaly('anm-3', 'node-5', 'cpu', 78, 'warning', 31)];
const NOTIFICATIONS = ([
  ['node', 'critical', 'node-12 went offline', 'No heartbeat for 5 minutes.', OFFLINE, 90, false], ['anomaly', 'warning', 'node-9 is short of memory', 'Memory has stayed above 85% for two hours.', LOW_MEMORY, 120, false],
  ['deploy', 'info', 'Agent rollout finished', 'Magnus agent 4.7.0 is on 12 of 12 nodes.', null, 60 * 26, true], ['skill', 'info', 'Skill approved: log-digest', 'Approved for every agent host.', null, 60 * 30, true],
] as const).map(([type, severity, title, message, nodeId, minutes, isRead], i) => ({ id: `ntf-${i + 1}`, type, severity, title, message, nodeId, nodeName: nodeId, sourceRef: null, metadata: {}, isRead, readAt: isRead ? ago(60 * 20) : null, createdAt: ago(minutes), suppressedBy: null }));
const cron = (id: string, nodeId: string, name: string, description: string, schedule: string, command: string, status = 'ACTIVE') => ({
  managed: null, id, nodeId, name, description, schedule, command, args: '[]', workingDirectory: null, timeoutSeconds: 600, status, lastRunAt: ago(60 * 9), lastRunExitCode: 0, nextRunAt: status === 'ACTIVE' ? ago(-60 * 15) : null,
  createdBy: 'admin', createdAt: ago(DAY * 20), updatedAt: ago(DAY * 2), environmentKeys: [], node: { name: nodeId },
});
const CRON = [cron('cron-1', 'node-5', 'nightly-backup', 'Back up the project files', '0 2 * * *', 'backup-projects'), cron('cron-2', 'node-1', 'index-rebuild', 'Rebuild the search index', '30 3 * * *', 'rebuild-index'), cron('cron-3', 'node-8', 'report-disk', 'Weekly disk report', '0 8 * * 1', 'disk-report', 'PAUSED')];
const CATEGORIES = [['Agent files', '#8b5cf6'], ['System', '#0ea5e9']].map(([name, color], i) => ({ id: `cat-${i + 1}`, name, description: i ? 'Units and settings for hosts' : 'Instructions agents start with', color, sortOrder: i, fileCount: i ? 1 : 2 }));
const LIBRARY = [['Team style guide', 'STYLE.md', 'text/markdown', 0], ['Research notes template', 'research.md', 'text/markdown', 0], ['Log rotation', 'logrotate.conf', 'text/plain', 1]].map(([name, fileName, mimeType, category], i) => ({
  id: `lib-${i + 1}`, name, fileName, mimeType, sizeBytes: 820 + i * 410, categoryId: CATEGORIES[Number(category)]!.id, tags: i === 2 ? ['system'] : ['writing'], createdBy: 'admin', createdAt: ago(DAY * 18), updatedAt: ago(DAY * (i + 1)), category: { id: CATEGORIES[Number(category)]!.id, name: CATEGORIES[Number(category)]!.name, color: CATEGORIES[Number(category)]!.color },
}));
const ROLE = {
  id: 'role-agents', name: 'agent-host', description: 'Hosts that run Ardent agents', libraryFileIds: ['lib-1'], skillNames: ['log-digest'], aptPackages: ['git', 'ripgrep'], npmPackages: [], dockerEnabled: false, dockerNonRoot: true, dockerImage: null, dockerVolumes: [],
  firewallEnabled: true, firewallMode: 'allowlist', firewallAllowRules: ['22/tcp'], status: 'active', createdAt: ago(DAY * 30), updatedAt: ago(DAY * 4), _count: { nodes: 4 }, envConfigKeys: [], envConfig: {},
};
const ROLLOUT = { id: 'rollout-1', type: 'command', rolloutStrategy: 'canary', status: 'completed', totalNodes: 12, completedNodes: 12, failedNodes: 0, createdBy: 'admin', createdAt: ago(60 * 27), startedAt: ago(60 * 27), completedAt: ago(60 * 26) };
const DEPENDENCIES = ok({ status: 'healthy', generatedAt: ago(1), checks: [
  ['postgres', 'Connected', 3], ['redis', 'Connected', 1], ['filesystem', 'Data directory writable', 2], ['hermes-inventory', 'Inventory current', 12], ['command-queue', '1 running, 0 queued', 4], ['retention-policy', 'Enforced daily', 1],
].map(([name, message, latencyMs]) => ({ name, status: 'pass', message, latencyMs })) });
const application = (id: string, kind: string, nodeId: string) => ({ id, projectId: 'example', serviceId: id, nodeId, kind, status: 'pass', observedAt: ago(1), result: { status: 'pass', observedAt: ago(1), checks: [{ name: 'ready', status: 'pass', detail: 'Answered 200', method: 'GET', path: '/health', httpStatus: 200, durationMs: 18 }], releaseRevision: null } });
const ardentProfile = (id: string, apiPort: number, running = true) => ({ id, name: id, backend: 'llamacpp', apiPort, running, a2aEnabled: true, channels: { web: true, chat: true }, error: null });
const ARDENT = ([['node-1', [ardentProfile('lead', 9910), ardentProfile('research', 9911)]], ['node-2', [ardentProfile('ops', 9910), ardentProfile('archivist', 9911, false)]]] as const).map(([nodeId, profiles]) => ({
  nodeId, nodeName: nodeId, hostname: `${nodeId}.example.internal`, reachable: true, error: null, installed: true, version: '3.10.2', capabilities: { studio: 2 }, owner: 'ardent', checkedAt: ago(1), profiles,
}));
const TIMELINE = ([
  ['command', 'info', 'uptime COMPLETED', 2, '/commands?commandId=cmd-1', 'node-3'], ['log', 'warn', 'cpu above its usual range', 31, '/anomalies', 'node-5'], ['command', 'error', 'systemctl status magnus-agent FAILED', 33, '/commands?commandId=cmd-6', OFFLINE],
  ['notification', 'critical', 'node-12 went offline', 90, '/notifications', OFFLINE], ['log', 'critical', 'memory above its usual range', 124, '/anomalies', LOW_MEMORY], ['deploy', 'info', 'Agent rollout finished', 60 * 26, '/rollouts', null],
] as const).map(([type, severity, title, minutes, href, node]) => ({ type, severity, title, node, timestamp: ago(minutes), href }));

// ---------------------------------------------------------------- one agent, one anomaly, one host's history
/** The last `count` samples up to now, oldest first, wandering around `middle`. */
const samples = (count: number, everyMinutes: number, middle: number) => Array.from({ length: count }, (_, i) => ({ at: ago((count - 1 - i) * everyMinutes), value: Math.round((middle + 4 * Math.sin(i / 3) + (i % 3)) * 10) / 10 }));
const snapshot = (node: Node, at: string, cpu: number, memory: number) => ({
  id: `hs-${node.id}-${at}`, nodeId: node.id, ...node.health, timestamp: at, cpuUsagePercent: cpu, memoryPercent: memory, cpuLoadAverage: JSON.stringify([1.2, 1.1, 0.9]), services: '[]', wazuh: '{}', systemUpdates: '{}', cockpitAvailable: false, source: 'agent',
  network: JSON.stringify([{ name: 'eth0', rxBytes: 8 * GB, txBytes: 3 * GB, rxErrors: 0, txErrors: 0, ipAddress: node.ipAddress }]),
});
const MINUTES: Record<string, number> = { '1h': 60, '6h': 360, '24h': 1440, '7d': 7 * DAY, '30d': 30 * DAY };
const task = (id: string, prompt: string, minutes: number) => ({ id, state: 'completed', prompt, result: 'Done.', error: null, backend: 'llamacpp', created_ms: NOW_MS - minutes * 60_000 });
/** What each tab of an agent's page reads. */
const PROFILE: Record<string, (id: string) => unknown> = {
  status: () => ({ backend: 'llamacpp' }),
  tasks: () => ({ tasks: [task('task-1', 'Summarize what changed in the release notes since Thursday.', 22), task('task-2', 'Check the chapter draft for claims without a source.', 190)] }),
  config: (id) => ({ text: `[agent]\nname = "${id}"\n\n[providers]\nselected = "llamacpp"\n\n[providers.llamacpp]\nbase_url = "http://127.0.0.1:8080"\nmodel = "local-7b"\n`, revision: 'demo-1' }),
  'identity/soul': (id) => ({ text: `# ${id}\n\nAnswer plainly. Cite a source for every claim.\n`, revision: 'demo-1' }),
  'identity/identity': (id) => ({ text: `You are ${id}, an Ardent agent in the example installation.\n`, revision: 'demo-1' }),
  providers: () => ({ selected: 'llamacpp', llamacpp: { state: 'ready', model: 'local-7b' }, codex: { state: 'not configured' } }),
  channels: () => ({ web: { enabled: true, state: 'ready' }, chat: { enabled: true, state: 'connected' } }),
  peers: () => ({ peers: [] }),
  skills: () => ({ skills: [{ name: 'log-digest', description: 'Group repeated log lines and report what changed since yesterday.', hash: 'd'.repeat(64), enabled: true }, { name: 'citation-check', description: 'Check that every claim in a draft has a source.', hash: 'e'.repeat(64), enabled: true }] }),
  'memory/status': (id) => ({ status: 'ready', agent_id: `ardent-${id}`, workspace_id: 'ardent-agents', retrieval: 'ready', storage: 'ready', reason: null }),
};
const DEEP: Route[] = [
  ['GET', /^\/api\/magnus\/nodes\/(node-\d+)\/health\/timeseries(\?.*)?$/, (match: RegExpMatchArray, url: URL) => {
    const node = findNode(match[1]);
    if (!node) return missing;
    const found = samples(48, (MINUTES[url.searchParams.get('period') ?? '1h'] ?? 60) / 48, url.searchParams.get('metric') === 'memory' ? node.health.memoryPercent - 4 : node.health.cpuUsagePercent);
    const values = found.map((item) => item.value);
    return ok({ timestamps: found.map((item) => item.at), values, min: Math.min(...values), max: Math.max(...values), avg: values.reduce((sum, value) => sum + value, 0) / values.length });
  }],
  ['GET', /^\/api\/magnus\/nodes\/(node-\d+)\/health\/history(\?.*)?$/, (match: RegExpMatchArray) => {
    const node = findNode(match[1]);
    if (!node) return missing;
    const memory = samples(60, 2, node.health.memoryPercent - 4);
    return ok(samples(60, 2, node.health.cpuUsagePercent).map((item, i) => snapshot(node, item.at, item.value, memory[i]!.value)).reverse());
  }],
  ['GET', /^\/api\/magnus\/hermes\/installations$/, ok([])],
  ['GET', /^\/api\/magnus\/assistant\/conversations\?.*$/, ok({ conversations: [], total: 0 })],
  ['GET', /^\/api\/magnus\/agents\/upgrade\/eligibility(\?.*)?$/, ok({
    version: '4.7.0', serverVersion: '4.7.0', upgradesEnabled: true, disabledReason: null, prerelease: false, release: { verified: true, integrity: 'sha512-example', reason: null }, latestRun: null,
    nodes: NODES.map((node) => ({ nodeId: node.id, name: node.name, version: '4.7.0', eligible: false, code: 'CURRENT', reason: 'Already on 4.7.0', upgrade: null, layout: 'versioned', managed: true, preflight: null })),
  })],
  ['GET', /^\/api\/magnus\/anomalies\/event\/(anm-\d)\/correlation$/, (match: RegExpMatchArray) => {
    const found = ANOMALIES.find((item) => item.id === match[1]);
    if (!found) return missing;
    const related = ANOMALIES.filter((item) => item.nodeId === found.nodeId);
    return ok({
      anomaly: found,
      group: { id: `group-${found.nodeId}`, timeWindow: { start: ago(130), end: ago(2) }, anomalies: related, affectedNodes: [found.nodeId], metrics: related.map((item) => item.metric), pattern: 'single-node pressure', relatedCommands: COMMANDS.filter((command) => command.nodeId === found.nodeId).map((command) => ({ id: command.id, nodeId: command.nodeId, command: commandText(command), status: command.status, createdAt: command.createdAt })) },
      analysis: { blastRadius: 'single-node', suspectedTriggers: ['The nightly index rebuild is still running'], recommendedActions: ['Check what is using memory on this node', 'Move the index rebuild to a larger node'], summary: `${found.metric} on ${found.nodeId} has stayed above its usual range.` },
    });
  }],
  ['GET', /^\/api\/magnus\/ardent\/installations\/(node-\d+)\/profiles\/([a-z]+)\/([a-z/]+)(\?.*)?$/, (match: RegExpMatchArray) => {
    const known = ARDENT.some((item) => item.nodeId === match[1] && item.profiles.some((profile) => profile.id === match[2]));
    const read = PROFILE[match[3]!];
    return known && read ? ok(read(match[2]!)) : missing;
  }],
  ['GET', /^\/api\/ardentstudio\/v1\/projects\/hivemem-servers$/, { mode: 'linked', servers: [{ id: AGENT_SERVER }] }],
  ['GET', /^\/api\/ardentstudio\/v1\/projects\/[^/]+\/tasks\?.*state=finished.*$/, { tasks: [] }],
  ['GET', /^\/api\/iam\/installations\/[a-z-]+\/roles(\?.*)?$/, { accessMode: 'explicit', assignments: [], nextCursor: null }],
];

const FLEET: Route[] = [
  ...DEEP,
  ['GET', /^\/api\/magnus\/console\/session$/, ok({ userId: 'usr_admin', role: 'ADMIN', capabilities: { hermes: true, terminal: false, agentVersion: '4.7.0', magnusVersion: '4.7.0', securityConsoleUrl: null } })],
  ['GET', /^\/api\/magnus\/system\/updates$/, ok({
    server: { current: '4.7.0', latest: null, latestMajor: null, updateAvailable: false, breaking: false, releases: [], newRequiredEnv: [], attention: [] },
    agents: { expected: '4.7.0', behind: [], ahead: [], unknown: [], upgradesEnabled: true },
  })],
  ['GET', /^\/api\/magnus\/stats\/overview$/, ok({
    nodes: { total: 12, online: 11, offline: 1, degraded: 0, provisioning: 0 }, commands: { total: 64, running: 1, pending: 0 }, cron: { total: 3, active: 2 }, health: { avgCpuPercent: 31.4, avgMemoryPercent: 52.1, reportingNodes: 11 }, codex: CODEX,
    recentCommands: COMMANDS.map((command) => ({ id: command.id, command: commandText(command), status: command.status, createdAt: command.createdAt, node: { name: command.node.hostname } })),
    recentAudit: AUDIT.map(({ id, action, timestamp, targetType, targetId }) => ({ id, action, timestamp, targetType, targetId })),
  })],
  ['GET', /^\/api\/magnus\/assistant\/insights$/, ok({ generatedAt: ago(3), insights: [
    { title: 'node-9 is short of memory', body: 'Memory has stayed above 85% for two hours on node-9.', severity: 'warning', category: 'capacity', nodeId: LOW_MEMORY },
    { title: 'node-12 stopped reporting', body: 'No heartbeat from node-12 for 95 minutes.', severity: 'critical', category: 'availability', nodeId: OFFLINE },
    { title: 'Agents are current', body: 'Every reporting node runs Magnus agent 4.7.0.', severity: 'success', category: 'versions' },
  ] })],
  ['GET', /^\/api\/magnus\/assistant\/insights\/pins$/, ok({ pins: [] })],
  ['GET', /^\/api\/magnus\/nodes(\?.*)?$/, listNodes],
  ['GET', /^\/api\/magnus\/nodes\/(node-\d+)$/, (match: RegExpMatchArray) => { const node = findNode(match[1]); return node ? ok(node) : missing; }],
  ['GET', /^\/api\/magnus\/nodes\/(node-\d+)\/health$/, (match: RegExpMatchArray) => {
    const node = findNode(match[1]);
    if (!node) return missing;
    return ok({ id: `hs-${node.id}`, nodeId: node.id, ...node.health, cpuLoadAverage: JSON.stringify([1.2, 1.1, 0.9]), services: '[]', wazuh: '{}', systemUpdates: '{}', cockpitAvailable: false, source: 'agent',
      network: JSON.stringify([{ name: 'eth0', rxBytes: 8 * GB, txBytes: 3 * GB, rxErrors: 0, txErrors: 0, ipAddress: node.ipAddress }]) });
  }],
  ['GET', /^\/api\/magnus\/nodes\/node-\d+\/credentials$/, (_match: RegExpMatchArray, url: URL) => {
    const id = url.pathname.split('/')[4]!;
    return ok([{ keyId: '9'.repeat(64), keyFingerprint: '9'.repeat(16), status: 'ACTIVE', origin: 'ENROLLMENT_TOKEN', boundFqdn: `${id}.example.internal`, evidenceSigning: true, evidenceSigningAt: ago(1), createdAt: ago(DAY * 30), lastUsedAt: ago(1), retireAt: null, revokedAt: null, revokedBy: null }]);
  }],
  ['GET', /^\/api\/magnus\/(health\/node-\d+\/forecast|nodes\/node-\d+\/gpu)$/, missing],
  ['GET', /^\/api\/magnus\/nodes\/system-updates\/summary$/, ok({ total: 12, reporting: 11, enabled: 10, actionNeeded: 1, rebootRequired: 1, nodes: NODES.map((node) => {
    const on = node.id !== 'node-8';
    return { id: node.id, name: node.name, hostname: node.hostname, nodeStatus: node.status, lastHeartbeatAt: node.lastHeartbeatAt, observedAt: node.lastHeartbeatAt, systemUpdates: node.id === OFFLINE ? null : {
      supported: true, platform: 'ubuntu', automaticUpdates: on ? 'enabled' : 'disabled', unattendedUpgradesInstalled: true, periodicUpdateListsEnabled: on, periodicUnattendedUpgradeEnabled: on, fullUpgradePolicyEnabled: on, timers: [], rebootRequired: node.id === 'node-3', rebootRequiredPackages: node.id === 'node-3' ? ['linux-image-generic'] : [],
    } };
  }) })],
  ['GET', /^\/api\/magnus\/nodes\/tailscale\/summary$/, ok({ total: 12, reporting: 0, expiryEnabled: 0, expiringSoon: 0, expired: 0, warningDays: 14, nodes: [] })],
  ['GET', /^\/api\/magnus\/roles\/applications\/list(\?.*)?$/, ok([])],
  ['GET', /^\/api\/magnus\/topology$/, ok({
    scannedAt: ago(2),
    nodes: NODES.map((node, i) => ({ id: node.id, name: node.name, hostname: node.hostname, ip: node.ipAddress, port: 4000, status: node.status, subnet: i < 6 ? '192.0.2.0/24' : '198.51.100.0/24', reachable: node.id !== OFFLINE, latencyMs: node.id === OFFLINE ? null : 3 + ((i * 7) % 19) })),
    edges: NODES.slice(1).map((node, i) => (i === 5 ? { from: 'node-1', to: node.id, latencyMs: 18, type: 'cross-subnet' } : { from: i < 5 ? 'node-1' : 'node-7', to: node.id, latencyMs: node.id === OFFLINE ? null : 2 + (i % 5), type: 'same-subnet' })),
    subnets: ['192.0.2.0/24', '198.51.100.0/24'].map((cidr, i) => ({ cidr, nodeCount: 6, nodes: NODES.slice(i * 6, i * 6 + 6).map((node) => node.id), isGateway: i === 0 })),
  })],
  ['GET', /^\/api\/magnus\/ops\/dependency-health$/, DEPENDENCIES],
  ['GET', /^\/api\/magnus\/ops\/timeline(\?.*)?$/, ok(TIMELINE)],
  ['GET', /^\/api\/magnus\/commands(\?.*)?$/, (_match: RegExpMatchArray, url: URL) => {
    const status = url.searchParams.get('status'); const node = url.searchParams.get('nodeId');
    const data = COMMANDS.filter((command) => (!status || command.status === status) && (!node || command.nodeId === node));
    return { success: true, data, meta: { count: data.length, hours: 24, pageSize: 50 } };
  }],
  ['GET', /^\/api\/magnus\/ops\/applications$/, { success: true, meta: { collector: { startedAt: ago(1), completedAt: ago(1), durationMs: 210, configured: 3, errors: 0, running: false } }, data: [application('memory', 'hivemem', 'node-1'), application('models', 'hive-router', 'node-1'), application('notes', 'http', 'node-6')] }],
  ['GET', /^\/api\/magnus\/ops\/maintenance$/, ok([{ id: 'mnt-1', reason: 'Replace a disk', nodeIds: JSON.stringify(['node-7']), serviceIds: '[]', actorId: 'admin', startsAt: ago(-60 * 20), endsAt: ago(-60 * 22), cancelledAt: null, createdAt: ago(60 * 3) }])],
  ['GET', /^\/api\/magnus\/ops\/capacity-advice$/, ok({ advisoryOnly: true, generatedAt: ago(2), nodes: ['node-1', LOW_MEMORY, 'node-6'].map((nodeId) => ({ nodeId, hostname: `${nodeId}.example.internal`, observedAt: ago(1), capacity: nodeId === LOW_MEMORY ? 'constrained' : 'available', recommendation: nodeId === LOW_MEMORY ? 'Move work off this node: memory is above 85%.' : 'Room for more work.' })) })],
  ['GET', /^\/api\/magnus\/ops\/readiness$/, ok({ generatedAt: ago(1), thresholds: { staleNodeMs: 180_000 }, nodes: NODES.map((node) => ({
    id: node.id, name: node.name, hostname: node.hostname, ipAddress: node.ipAddress, status: node.status, operationalStatus: node.status, role: node.role?.name ?? null, agentVersion: node.agent.version, agentStatus: node.agent.status, nodeVersion: 'v24.22.3', os: node.os, arch: node.arch,
    lastHeartbeatAt: node.lastHeartbeatAt, heartbeatAgeMs: node.id === OFFLINE ? 5_700_000 : 60_000, stale: node.id === OFFLINE, deployEligible: node.status === 'ONLINE', destructiveActionsBlocked: node.id === OFFLINE,
    health: { timestamp: node.health.timestamp, cpuUsagePercent: node.health.cpuUsagePercent, memoryPercent: node.health.memoryPercent, diskWarnings: [] }, hermes: null, secretFingerprint: { match: 'match', state: 'active' },
  })) })],
  ['GET', /^\/api\/magnus\/ops\/incident-summary(\?.*)?$/, ok({ generatedAt: ago(1), node: null, windowHours: 24, likelyCauses: ['node-12 stopped sending heartbeats 95 minutes ago.', 'node-9 has been above 85% memory for two hours.'], blastRadius: '2 of 12 nodes', artifacts: {
    commands: COMMANDS.filter((command) => command.status === 'FAILED').map((command) => ({ id: command.id, status: command.status, command: commandText(command), createdAt: command.createdAt })),
    logs: [{ id: 'log-1', level: 'warn', source: 'kernel', message: 'Out of memory: killed process 4312 (indexer)', timestamp: ago(118) }],
    anomalies: ANOMALIES.map(({ id, metric, severity, value, createdAt }) => ({ id, metric, severity, value, createdAt })), notifications: NOTIFICATIONS.slice(0, 2).map(({ id, type, severity, title, createdAt }) => ({ id, type, severity, title, createdAt })),
  } })],
  ['GET', /^\/api\/magnus\/anomalies\/summary$/, ok({ totalActive: 3, byNode: [{ nodeId: LOW_MEMORY, nodeName: LOW_MEMORY, count: 2, metrics: ['memory', 'swap'] }, { nodeId: 'node-5', nodeName: 'node-5', count: 1, metrics: ['cpu'] }], bySeverity: { critical: 1, warning: 2 } })],
  ['GET', /^\/api\/magnus\/anomalies(\?.*)?$/, ok({ anomalies: ANOMALIES, total: ANOMALIES.length })],
  ['GET', /^\/api\/magnus\/remediation\/rules$/, { data: [{ id: 'rule-1', name: 'Collect diagnostics when memory is critical', description: 'Gathers evidence only. Changes nothing.', metric: 'memory', severityThreshold: 'critical', agentDefinitionId: 'diagnostics.v1', input: '', cooldownMinutes: 60, maxConcurrentRuns: 1, nodeFilter: null, enabled: true, createdBy: 'admin', createdAt: ago(DAY * 12), updatedAt: ago(DAY * 5), runbookVersion: 'diagnostics.v1', disposition: 'approval_required', _count: { executions: 1 } }] }],
  ['GET', /^\/api\/magnus\/remediation\/executions(\?.*)?$/, { data: { executions: [{ id: 'exe-1', ruleId: 'rule-1', anomalyEventId: 'anm-1', nodeId: LOW_MEMORY, orchestraRunId: null, status: 'awaiting_approval', input: JSON.stringify({ runbookVersion: 'diagnostics.v1', nodeId: LOW_MEMORY, command: 'magnus-diagnostics', args: ['memory'], expiresAt: '2027-12-01T00:00:00.000Z', timeoutSeconds: 60 }), output: null, triggeredAt: ago(122), completedAt: null, rule: { name: 'Collect diagnostics when memory is critical', metric: 'memory', agentDefinitionId: 'diagnostics.v1' } }], total: 1, page: 1, pageSize: 50 } }],
  ['GET', /^\/api\/magnus\/notifications\/unread-count$/, ok({ count: 2 })],
  ['GET', /^\/api\/magnus\/notifications\/preferences$/, ok([['node', 'warning'], ['anomaly', 'warning'], ['deploy', 'info']].map(([category, minSeverity], i) => ({ id: `prf-${i}`, userId: 'usr_admin', channel: 'in_app', category, enabled: true, minSeverity, createdAt: ago(DAY * 30), updatedAt: ago(DAY * 30) })))],
  ['GET', /^\/api\/magnus\/notifications(\?.*)?$/, ok({ notifications: NOTIFICATIONS, total: NOTIFICATIONS.length, page: 1, pageSize: 20 })],
  ['GET', /^\/api\/magnus\/cron$/, ok(CRON)],
  ['GET', /^\/api\/magnus\/skills$/, ok([{ name: 'log-digest', version: '1.3.0', description: 'Groups repeated log lines and reports what changed.', author: 'admin', tags: ['operations'], files: ['SKILL.md'], installations: ['node-1', 'node-2'].map((nodeId) => ({ nodeId, status: 'installed', version: '1.3.0' })) }])],
  ['GET', /^\/api\/magnus\/rollouts$/, ok([ROLLOUT])],
  ['GET', /^\/api\/magnus\/rollouts\/rollout-1$/, ok({ ...ROLLOUT, strategy: 'canary', metadata: {}, targets: NODES.map((node) => ({ id: `tgt-${node.id}`, rolloutId: 'rollout-1', nodeId: node.id, status: 'completed', error: null, startedAt: ago(60 * 27), completedAt: ago(60 * 26), commandId: null, evidence: {}, node: { hostname: node.hostname }, hostname: node.hostname })) })],
  // The audit trail is read a calendar day at a time, so its days follow the visitor's clock.
  ['GET', /^\/api\/magnus\/audit\/days$/, () => ok([new Date().toISOString().slice(0, 10)])],
  ['GET', /^\/api\/magnus\/audit\?.*$/, { success: true, data: AUDIT, meta: { verification: { valid: true, totalEntries: AUDIT.length, brokenAtIndex: -1, legacyEntries: 0, state: 'verified' }, total: AUDIT.length, page: 1, pageSize: 200, hasMore: false } }],
  ['GET', /^\/api\/magnus\/webhooks$/, ok({ endpoints: [{ id: 'whk-1', name: 'Team channel', url: 'https://chat.example.com', urlConfigured: true, type: 'generic', secretConfigured: true, headersConfigured: false, events: JSON.stringify(['node.offline']), active: true, retries: 3, timeoutMs: 5000, createdBy: 'admin', createdAt: ago(DAY * 25), updatedAt: ago(DAY * 9), _count: { deliveries: 7 } }] })],
  ['GET', /^\/api\/magnus\/roles$/, ok([ROLE])],
  ['GET', /^\/api\/magnus\/library\/categories$/, ok(CATEGORIES)],
  ['GET', /^\/api\/magnus\/library\/files(\?.*)?$/, (_match: RegExpMatchArray, url: URL) => {
    const category = url.searchParams.get('categoryId');
    const files = LIBRARY.filter((file) => !category || file.categoryId === category);
    const pageSize = Number(url.searchParams.get('pageSize') ?? 50);
    return { success: true, data: files.slice(0, pageSize), meta: { total: files.length, page: 1, pageSize, hasMore: files.length > pageSize } };
  }],
  ['GET', /^\/api\/magnus\/library\/files\/(lib-\d)$/, (match: RegExpMatchArray) => { const file = LIBRARY.find((item) => item.id === match[1]); return file ? ok({ ...file, content: `# ${file.name}\n\nExample text.\n` }) : missing; }],
  ['GET', /^\/api\/magnus\/ops\/hermes-effective-state$/, ok({ generatedAt: ago(1), installations: [{ id: 'hi-1', hostname: 'node-1.example.internal', status: 'ready', profiles: 1, desiredSkills: 1, effectiveEnabledSkills: 1, driftedSkills: [], followOn: 'No action needed.' }] })],
  ['GET', /^\/api\/magnus\/hermes-registry\/held-captures$/, ok({ total: 0, captures: [] })],
  ['GET', /^\/api\/magnus\/codex\/installations(\?.*)?$/, ok([{
    nodeId: 'node-4', nodeName: 'node-4', hostname: 'node-4.example.internal', nodeStatus: 'ONLINE', lastHeartbeatAt: ago(1), reachable: true, installed: true, user: 'builder', version: '1.2.0', latestVersion: '1.2.0', updateAvailable: false, provenance: 'npm', updateSupported: true,
    auth: { status: 'authenticated', mode: 'chatgpt', oauth: true, tokenExpiresAt: ago(-DAY * 6), tokenExpired: false, refreshTokenPresent: true, lastRefreshAt: ago(60 * 5), planType: null, autoLoggedOut: false, message: 'Signed in.' }, checkedAt: ago(4), error: null,
  }])],
  ['GET', /^\/api\/magnus\/node-credentials\/summary$/, ok({
    mode: 'enforce', serverKey: { keyId: 'e'.repeat(64), keyFingerprint: 'e'.repeat(16) }, legacyUpgrade: { open: false, until: ago(DAY * 10) }, nodes: { total: 12, active: 12, none: 0, revoked: 0, evidenceSigning: 12 }, pendingBindings: 0,
    legacyUse: { windowHours: 24, nodes: 0, request: 0, evidence: 0, outbound: 0, lastUsedAt: null, unattributedSinceStart: 0 }, enforceReady: true, blockers: [], generatedAt: ago(1),
  })],
  ['GET', /^\/api\/magnus\/node-credentials\/pending-bindings(\?.*)?$/, ok([])],
  ['GET', /^\/api\/magnus\/ardent\/installations$/, ok(ARDENT)],
  ['GET', /^\/api\/magnus\/ardent\/installations\/(node-\d+)$/, (match: RegExpMatchArray) => { const found = ARDENT.find((item) => item.nodeId === match[1]); return found ? ok(found) : missing; }],
  ['GET', /^\/api\/magnus\/ardent\/profiles$/, ok(ARDENT.flatMap((item) => item.profiles.map((profile) => ({ ...profile, nodeId: item.nodeId, nodeName: item.nodeName, hostname: item.hostname, installationVersion: item.version, reachable: true }))))],
  ['GET', /^\/api\/magnus\/ardent\/dependencies$/, ok(['hivemem', 'hiveskills', 'emberpath'].map((name) => ({ name, status: 'usable', source: 'registry', endpoint: `${AGENTS_ORIGIN}/api/${name}`, capabilities: [] })))],
];

// ---------------------------------------------------------------- identity
const role = (name: string, label: string) => ({ roleId: `role_${name}`, grantedAt: ago(DAY * 20), grantedBy: null, role: { name, label } });
const client = (id: string, name: string, clientType = 'public') => ({ id, name, description: null, active: true, clientType, redirectUris: clientType === 'public' ? ['https://ops.example.com/auth/callback'] : [], grantTypes: [clientType === 'public' ? 'authorization_code' : 'client_credentials'], firstParty: true, createdAt: ago(DAY * 30), updatedAt: ago(DAY * 2) });
const iamEvent = (id: number, eventType: string, category: string, username: string, outcome: string, minutes: number) => ({ id: `iae-${id}`, timestamp: ago(minutes), eventType, category, actorId: `iu_${id}`, actorType: 'USER', actorEmail: `${username}@example.com`, ipAddress: '192.0.2.50', hostName: null, resourceType: null, resourceId: null, action: eventType, outcome, source: 'oathweave', detail: null });
const IDENTITY: Route[] = [
  ['GET', /^\/api\/iam\/installations(\?.*)?$/, { nextCursor: null, data: [
    { id: AGENT_SERVER, origin: AGENTS_ORIGIN, status: 'active', products: ['emberpath', 'hivemem', 'hiveskills', 'chattermost'], keyFingerprint: 'aaaa:bbbb:cccc:dddd' },
    { id: 'agents-lab', origin: 'https://agents-lab.example.com', status: 'pending', products: ['emberpath', 'hivemem'], keyFingerprint: '1111:2222:3333:4444' },
  ] }],
  ['POST', /^\/api\/iam\/installations\/join-tokens$/, () => ({ token: 'hjt_demo-token-that-joins-nothing', expiresAt: ago(-15) })],
  ['GET', /^\/api\/iam\/audit\/stats$/, { totalEvents: 1840, successCount: 1795, failureCount: 38, deniedCount: 7, byCategory: { AUTH: 1210, TOKEN: 540, ADMIN: 90 } }],
  ['GET', /^\/api\/iam\/audit(\?.*)?$/, { events: [iamEvent(1, 'auth.login', 'AUTH', 'alice', 'SUCCESS', 8), iamEvent(2, 'auth.login', 'AUTH', 'bob', 'FAILURE', 34), iamEvent(3, 'role.assign', 'ADMIN', 'alice', 'SUCCESS', 180)], total: 3, page: 1, limit: 50 }],
  ['GET', /^\/api\/iam\/auth\/sessions$/, { sessions: [{ id: 'ses-1', createdAt: ago(60 * 3), expiresAt: ago(-60 * 5), ipAddress: '192.0.2.50', userAgent: 'This browser', stepUpVerifiedAt: null, current: true }, { id: 'ses-2', createdAt: ago(DAY), expiresAt: ago(-60 * 2), ipAddress: '192.0.2.61', userAgent: 'Phone', stepUpVerifiedAt: null, current: false }] }],
  ['GET', /^\/api\/iam\/sessions$/, { sessions: ['alice', 'bob'].map((username, i) => ({ id: `ses-${i + 1}`, userId: `iu_${i + 1}`, ipAddress: `192.0.2.${50 + i}`, userAgent: 'Firefox', riskScore: 0, riskFactors: [], stepUpVerifiedAt: null, createdAt: ago(60 * (i + 2)), expiresAt: ago(-60 * 6), user: { email: `${username}@example.com`, username, displayName: username === 'alice' ? 'Alice Example' : 'Bob Example' } })) }],
  ['GET', /^\/api\/iam\/service-accounts$/, { serviceAccounts: [['magnus-agents', 'Lets Magnus read agent profiles'], [`registry-${AGENT_SERVER}`, 'Reports what the Agent server runs']].map(([name, description], i) => ({ id: `sa_${i + 1}`, name, description, keyPrefix: `sa_${i + 1}x`, active: true, expiresAt: null, lastUsedAt: ago(4), createdAt: ago(DAY * 28), updatedAt: ago(DAY * 2), clientId: null, client: null, roles: [role('service', 'Service')] })) }],
  ['GET', /^\/api\/iam\/clients$/, { clients: [client('hivexui-magnus', 'Magnus in the console'), client('hivexui-oathweave', 'Oathweave in the console'), client(AGENT_CLIENT, 'Agent server agents-east')] }],
  ['GET', /^\/api\/iam\/system-users$/, { systemUsers: [] }],
  ['GET', /^\/api\/iam\/password-policy$/, { policy: { name: 'default', minLength: 14, maxLength: 128, requireUppercase: true, requireLowercase: true, requireNumbers: true, requireSpecial: false, maxAgeDays: 0, historyCount: 5, lockoutAttempts: 8, lockoutDurationMin: 15 } }],
];

// ---------------------------------------------------------------- security
const scope = { installationId: 'example-ops', applicationIds: ['notes'], targetIds: ['node-6'] };
const DIGEST = 'a'.repeat(64);
const FINDING = { id: 'finding-1', scope, kind: 'hardening', identity: DIGEST, component: 'notes', weakness: 'configuration-permissions', title: 'Other accounts can read the notes settings file', severity: 'medium', confidence: 1, validity: 'validated', rationale: 'The settings file on node-6 is readable by every account. The reviewed profile allows only its owner.', evidenceIds: ['evidence-1'], classifications: [], priority: 40 };
const RECOMMENDATION = {
  plan: {
    id: 'plan-1', revision: 1, scope, campaignId: 'campaign-1', objective: 'Protect the notes settings file', findingIds: [FINDING.id], evidenceIds: ['evidence-1'],
    actions: [{ id: 'action-1', version: 'file-mode.v1', class: 'host-change', targetId: 'node-6', targetKind: 'host', requiredCapabilities: ['embermend:file-mode.v1'], parameters: { resourceId: 'notes-settings', mode: '0600', beforeDigest: DIGEST }, preconditions: { environment: 'example' }, dependsOn: [], verificationIds: ['check-1'], recovery: 'Put the original file mode back, after its own approval.', expectedRevision: null, patchDigest: null, disruption: 'none' }],
    explanation: 'Let only the file\'s owner read it, then check that the notes service can still start.', impact: 'No restart is planned.', uncertainty: [], notBefore: ago(240), expiresAt: '2027-10-01T00:00:00Z', stopConditions: ['failed-verification'], maxUnavailable: 1, canaryTargetId: 'node-6',
  },
  digest: DIGEST, status: 'explained', publications: [{ id: 'publication-1', planId: 'plan-1', revision: 1, digest: DIGEST, surface: 'hivexui', explanation: 'Published for review', publishedAt: ago(200) }], executions: [], campaign: { id: 'campaign-1', installationId: scope.installationId, paused: false, generation: 1, createdAt: ago(240) },
};
const OCCURRENCE = { id: 'occurrence-1', findingId: FINDING.id, subjectId: 'node-6', branch: null, revision: null, artifactDigest: null, sourceState: 'not-applicable', runtimeState: 'unknown', coverage: { status: 'partial', requested: ['configuration'], examined: ['configuration'], excluded: [], failures: [], mode: 'full', observedAt: ago(240) }, evidenceIds: ['evidence-1'], recurrenceOf: null };
const SECURITY: Route[] = [
  ['GET', /^\/api\/embermend\/api\/v1\/recommendations(\?.*)?$/, [RECOMMENDATION]],
  ['GET', /^\/api\/embermend\/api\/v1\/findings\?occurrences=page$/, [{ finding: FINDING, occurrences: [OCCURRENCE], nextOccurrenceCursor: null }]],
  ['GET', /^\/api\/embermend\/api\/v1\/readiness$/, { status: 'ready', serviceAvailable: true, assessmentReady: true, managedDispatch: false, eligibleTargets: 11, blockers: [], capabilities: null }],
];

// ---------------------------------------------------------------- memory, models and skills
const WORKSPACE = 'ardent-agents';
const AGENTS = [['ardent-lead', 'Lead'], ['ardent-research', 'Research'], ['ardent-ops', 'Operations']] as const;
const memory = (i: number, agent: string, type: string, content: string, tags: string[]) => ({
  agent_id: agent, confidence: 0.7 + (i % 3) / 10, confidence_provenance: [], content, corroborated_by: [], created_at: ago(i * 47), deleted_at: null, effective_confidence: null, endorsed_by: [], endorsements: i % 4, expires_at: null, id: `mem-${i}`,
  importance: 0.4 + (i % 5) / 10, metadata: {}, observed_at: null, opposed_by: [], redaction_policy: 'none', relationships: [], retention_class: 'standard', sanitization_warnings: null, scope: i % 3 === 0 ? 'private' : 'shared', sensitivity: 'internal',
  session_id: `ses-${(i % 4) + 1}`, source: 'conversation', superseded_at: null, superseded_by: null, supersedes: null, tags, type, updated_at: ago(i * 47), valid_from: null, valid_to: null, workspace_id: WORKSPACE,
});
export const MEMORIES = [
  memory(1, 'ardent-lead', 'semantic', 'The archive project wants short summaries with a citation for every claim.', ['style']),
  memory(2, 'ardent-ops', 'procedural', 'Drain a node in Magnus before restarting its agent profiles.', ['runbook']),
  memory(3, 'ardent-research', 'episodic', 'Compared three tide-table sources. The harbour authority feed was the most complete.', ['research']),
  memory(4, 'ardent-lead', 'semantic', 'Release notes go out on Thursdays after the review meeting.', ['schedule']),
  memory(5, 'ardent-ops', 'episodic', 'node-9 ran out of memory during the nightly index rebuild.', ['incident']),
  memory(6, 'ardent-research', 'semantic', 'Use the 2025 census tables, not the 2020 estimates, for population figures.', ['sources']),
  memory(7, 'ardent-lead', 'procedural', 'Ask the reviewer before publishing a chapter with open questions.', ['review']),
  memory(8, 'ardent-ops', 'semantic', 'Backups finish by 02:40. Schedule heavy jobs after that.', ['schedule']),
];
const words = (text: string) => text.toLowerCase().split(/\W+/).filter((word) => word.length > 2);
const job = (i: number, task: string, status: string, minutes: number) => ({ created_at: ago(minutes), error: null, finished_at: null, id: `job-${i}`, not_before: null, owner_agent_id: 'ardent-lead', peer_id: null, priority: 5, retry_count: 0, session_id: `ses-${i}`, started_at: status === 'in_progress' ? ago(1) : null, status, task_type: task, work_unit_key: `wu-${i}`, workspace_id: WORKSPACE });
const skill = (slug: string, name: string, description: string, i: number) => ({ slug, name, description, homepage: null, enabled: true, createdAt: ago(DAY * (30 - i)), updatedAt: ago(60 * (i + 2)) });
const SKILLS = [skill('summarize', 'Summarize', 'Condense long documents into cited summaries.', 0), skill('translate', 'Translate', 'Translate text between languages.', 1), skill('log-digest', 'Log digest', 'Group repeated log lines and report what changed since yesterday.', 2), skill('citation-check', 'Citation check', 'Check that every claim in a draft has a source.', 3)];
const ROUTERS = [['prv_a', 'router-a', 'Router A', 'OPENAI_GENERIC'], ['prv_b', 'router-b', 'Router B', 'OLLAMA'], ['prv_c', 'router-c', 'Router C', 'ANTHROPIC']].map(([id, slug, name, kind]) => ({ id, slug, name, kind }));
const TRACES = ([['default', 0, 'model-large', 200, 2], ['local', 1, 'local-7b', 200, 4], ['default', 0, 'model-large', 200, 9], ['default', 2, 'model-chat', 200, 15], ['local', 1, 'local-7b', 200, 21], ['default', 2, 'model-chat', 429, 34], ['default', 0, 'model-large', 200, 34], ['local', 1, 'local-7b', 200, 48]] as const).map(([route, router, model, status, minutes], i) => ({
  id: `tr_${i + 1}`, requestId: `req_${i + 1}`, method: 'POST', path: '/v1/chat/completions', endpointKind: 'v1.chat.completions', routeKey: route, statusCode: status, outcome: status === 200 ? 'success' : 'failure', estimatedUsage: false, providerId: ROUTERS[router]!.id, providerKind: ROUTERS[router]!.kind, providerModel: model,
  clientApiKeyId: 'ck_1', decisionJson: '{}', requestHeadersJson: null, responseHeadersJson: null, requestMetaJson: null, responseMetaJson: null, usageJson: JSON.stringify({ prompt_tokens: 400 + i * 37, completion_tokens: 120 + i * 11 }), retentionJson: null, requestBodyPath: null, responseBodyPath: null, reasoningBodyPath: null,
  startedAt: ago(minutes), endedAt: ago(minutes), durationMs: 380 + ((i * 263) % 1900), createdAt: ago(minutes), provider: ROUTERS[router], clientApiKey: null,
}));
const AGENT: Route[] = [
  ['GET', /^\/api\/memory\/stats$/, { agents: 3, conclusions: 41, episodes: 186, memories: 1284, messages: 5310, queue_jobs: 2, sessions: 72, webhook_deliveries: 0, webhooks: 0, workspaces: 2 }],
  ['GET', /^\/api\/memory\/queue\/status(\?.*)?$/, { dead_letter_count: 0, failed_count: 0, in_progress_count: 1, pending_count: 1, total: 2, limit: 8, offset: 0, jobs: [job(1, 'summary', 'in_progress', 1), job(2, 'consolidation', 'pending', 3)], worker: { enabled: true, error: null, heartbeat: ago(0), last_success: ago(2), managed: true, oldest_pending_seconds: 180, pending_jobs: 1, ready: true, recovered_on_startup: 0, running: true, state: 'running' } }],
  ['GET', /^\/api\/memory\/memories\/browse(\?.*)?$/, { limit: 12, memories: MEMORIES, results: MEMORIES, next_cursor: null, offset: 0, total: MEMORIES.length }],
  // Word matching stands in for HiveMem's search by meaning.
  ['POST', /^\/api\/memory\/memories\/search(\?.*)?$/, (_match: RegExpMatchArray, _url: URL, request: MockRequest) => {
    const wanted = words(String((request.json() as { query?: unknown } | null)?.query ?? ''));
    const results = MEMORIES.map((item) => ({ item, score: wanted.length ? wanted.filter((word) => item.content.toLowerCase().includes(word)).length / wanted.length : 0 })).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score);
    return { collections_searched: ['semantic', 'episodic', 'procedural'], total_searched: MEMORIES.length, results: results.map(({ item, score }) => ({ collection: item.type, is_own: false, memory: item, score })) };
  }],
  ['GET', /^\/api\/memory\/sessions(\?.*)?$/, ['Archive chapter review', 'Fleet maintenance', 'Tide table research'].map((title, i) => ({ created_at: ago(300 * (i + 1)), deleted_at: null, metadata: {}, owner_agent_id: AGENTS[i]![0], scope: 'shared', session_id: `ses-${i + 1}`, title, updated_at: ago(30 * (i + 1)), workspace_id: WORKSPACE }))],
  ['GET', /^\/api\/memory\/agents$/, AGENTS.map(([agent, name], i) => ({ active: true, agent_id: agent, created_at: ago(DAY * 20), description: `${name} agent profile`, display_name: name, memory_counts: { semantic: 210 - i * 40, episodic: 160 - i * 30, procedural: 48 - i * 9 }, updated_at: ago(5) }))],
  ['GET', /^\/api\/memory\/graph\/entities(\?.*)?$/, [['Sunken Archive', 'project'], ['Market scan', 'project'], ['node-9', 'host'], ['Harbour authority', 'organization'], ['Census 2025', 'dataset']].map(([label, type], i) => ({ id: `ent-${i + 1}`, label, metadata: {}, record_type: 'entity', type }))],
  ['GET', /^\/api\/memory\/webhooks$/, []],
  ['GET', /^\/api\/emberpath\/traces(\?.*)?$/, { data: TRACES, nextCursor: null }],
  ['GET', /^\/api\/skills\/(v1|admin)\/skills$/, SKILLS],
  ['GET', /^\/api\/skills\/admin\/updates$/, { enabled: true, installed: '1.15.0', checkedAt: ago(30) }],
  ['GET', /^\/api\/chat\/api\/v4\/teams\/[^/]+\/channels(\?.*)?$/, []],
  ['GET', /^\/api\/chat\/api\/v4\/channels\/[^/]+\/agent-policy$/, {}],
  ['POST', /^\/api\/chat\/api\/v4\/posts\/ids\/reactions$/, {}],
];

// ---------------------------------------------------------------- the installation and its inbox
const NAMES: Record<string, string> = { oathweave: 'Oathweave', magnus: 'Magnus', cindertrace: 'Cindertrace', embermend: 'Embermend', ardentstudio: 'Ardent Project Studio', emberpath: 'Emberpath', hivemem: 'HiveMem', hiveskills: 'HiveSkills', chattermost: 'ChatterMost' };
const ON: Record<'ops' | 'agents', string[]> = { ops: ['oathweave', 'magnus', 'cindertrace', 'embermend', 'ardentstudio'], agents: ['emberpath', 'hivemem', 'hiveskills', 'chattermost'] };
const registryProduct = (id: string) => ({ id, displayName: NAMES[id], description: `${NAMES[id]} in the example installation.`, links: { repository: null, documentation: null, license: null, licenseSpdx: null }, consoleSection: id, required: false, installed: true, dependencies: [] });
const FEEDS: Record<string, string> = { magnus: '/hive/events', cindertrace: '/hive/events', embermend: '/api/v1/hive/events', hiveskills: '/v1/hive/events' };
const event = (product: string, id: string, type: string, severity: string, title: string, summary: string, minutes: number, path: string) => ({ id: `${product}:${id}`, product, type, severity, title, summary, occurredAt: ago(minutes), link: { product, path } });
const RELEASE = { version: '4.0.13', manifestDigest: 'c'.repeat(64) };
const component = (id: string, host: string) => {
  const imageDigest = `sha256:${String(Object.keys(NAMES).indexOf(id) + 1).repeat(64)}`;
  return { id, displayName: NAMES[id], kind: 'product', source: 'release', status: 'installed', inventoryHost: host, pinned: { version: PINS[id], image: `registry.example.com/${id}@${imageDigest}`, imageDigest }, recorded: null };
};
const PINS: Record<string, string> = { oathweave: '2.13.0', magnus: '4.7.0', cindertrace: '0.14.1', embermend: '0.9.0', ardentstudio: '0.15.0', emberpath: '2.16.1', hivemem: '1.19.0', hiveskills: '1.15.0', chattermost: '0.14.0' };
const inventory = (id: string, kind: 'ops' | 'agents') => {
  const components = ON[kind].map((product) => component(product, id));
  return {
    schema: 1, installationId: id, kind, tenant: 'example', release: RELEASE, phase: 'complete', observedAt: ago(6), components,
    hosts: [{ host: id, active: true, unreachable: false, receipt: { version: RELEASE.version, digest: RELEASE.manifestDigest }, transactionPhase: null, catalog: components.map((item) => ({ id: item.id, version: item.pinned.version, image: item.pinned.image })),
      services: components.map((item) => ({ service: item.id, image: item.pinned.image, runningImage: item.pinned.image, imageId: item.pinned.imageDigest, imageMatches: true, state: 'running', health: 'healthy' })) }],
  };
};
const installation = (edition: 'ops' | 'agents'): Route[] => [
  ['GET', /^\/api\/registry\/v1\/inventory$/, () => inventory(edition === 'ops' ? 'example-ops' : AGENT_SERVER, edition)],
  ['GET', /^\/api\/registry\/v1\/agent-servers\/agents-east\/inventory$/, () => inventory(AGENT_SERVER, 'agents')],
  ['GET', /^\/api\/registry\/v1\/agent-servers(\?.*)?$/, { schema: 1, tenant: 'example', agentServers: [
    { id: AGENT_SERVER, kind: 'agents', status: 'active', origin: AGENTS_ORIGIN, release: RELEASE, phase: 'complete', revision: 12, linkProtocol: 1, products: ON.agents, joinedAt: ago(DAY * 28), lastSeenAt: ago(6), updatedAt: ago(6) },
    { id: 'agents-lab', kind: 'agents', status: 'pending', origin: 'https://agents-lab.example.com', release: null, phase: null, revision: 0, linkProtocol: 1, products: [], joinedAt: null, lastSeenAt: null, updatedAt: ago(14) },
  ] }],
  ['GET', /^\/api\/registry\/health\/ready$/, { status: 'ready', readOnly: false }],
  ['GET', /^\/api\/(iam|memory|security|magnus|emberpath|ardentstudio)\/health\/ready$/, { status: 'ok' }],
  ['GET', /^\/api\/skills\/healthz$/, { status: 'ok' }],
  ['GET', /^\/api\/chat\/api\/v4\/system\/ping$/, { status: 'OK' }],
  ['GET', /^\/api\/registry\/v1\/installation$/, { schema: 1, id: edition === 'ops' ? 'example-ops' : AGENT_SERVER, products: ['hive-registry', ...ON[edition]] }],
  ['GET', /^\/api\/registry\/v1\/products\?installed=true$/, { schema: 1, products: ON[edition].map(registryProduct) }],
  ['GET', /^\/api\/registry\/v1\/products\/hive-registry$/, { ...registryProduct('hive-registry'), displayName: 'Hive Registry', description: 'What this installation runs.', consoleSection: null, required: true, capabilities: { 'inventory.v1': { path: '/v1/inventory' } } }],
  ['GET', /^\/api\/registry\/v1\/products\/([a-z]+)\/connection$/, (match: RegExpMatchArray) => ({ id: match[1], consolePath: null, browserPrefix: `/api/${match[1]}`, nativeApis: {}, documentation: null, capabilities: FEEDS[match[1]!] ? { 'events.v1': { path: FEEDS[match[1]!] } } : {} })],
  ['GET', /^\/api\/magnus\/hive\/events(\?.*)?$/, { data: [event('magnus', 'ntf-1', 'node.offline', 'critical', 'node-12 went offline', 'No heartbeat for 5 minutes.', 90, '/fleet/nodes/node-12'), event('magnus', 'ntf-2', 'node.memory', 'warning', 'node-9 is short of memory', 'Memory has stayed above 85% for two hours.', 120, '/fleet/nodes/node-9')], nextCursor: null }],
  ['GET', /^\/api\/security\/hive\/events(\?.*)?$/, { data: [event('cindertrace', 'case-1', 'case.opened', 'warning', 'Case opened: repeated sign-in failures', 'Five failed sign-ins for bob from one address.', 35, '/security-fusion/cases/case-1')], nextCursor: null }],
  ['GET', /^\/api\/embermend\/api\/v1\/hive\/events(\?.*)?$/, { data: [event('embermend', 'plan-1', 'recommendation.created', 'info', 'New recommendation: protect the notes settings file', 'Let only its owner read it on node-6.', 200, '/?page=embermend&plan=plan-1')], nextCursor: null }],
  ['GET', /^\/api\/skills\/v1\/hive\/events(\?.*)?$/, { data: [event('hiveskills', 'rel-1', 'release.published', 'info', 'Skill published: log-digest 1.3.0', 'Signed and added to the stable channel.', 60 * 30, '/?page=skills')], nextCursor: null }],
];

export const showcaseRoutes = (edition: 'ops' | 'agents'): Route[] => [...installation(edition), ...FLEET, ...IDENTITY, ...SECURITY, ...AGENT];
