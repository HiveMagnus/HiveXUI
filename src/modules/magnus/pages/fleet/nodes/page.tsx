import { RuntimePanel } from './runtime-panel';
import { useEffect, useState, type ReactNode } from 'react';
import { AlertCircle, AlertTriangle, ArrowUpCircle, Loader2, Pencil, Plus, Power, RefreshCcwDot, RefreshCw, Server, ShieldCheck } from 'lucide-react';
import { systemUpdatesSummaryResponseSchema, tailscaleSummaryResponseSchema } from '@contracts/magnus/browser';
import { Badge, Button, EmptyState, IconButton, PageHeader, StatusDot, statusTone, DataTable, sortBy, sortTime, LoadingRows, ResourceError, type DataTableColumn } from '@ui';
import { relativeTime } from '@lib/format';
import { cn } from '@lib/cn';
import { magnus, segment } from '../../../api/client';
import { errorMessage } from '../../../api/errors';
import { useMagnusResource } from '../../../api/use-resource';
import { FxMeter, FxPanel, PageItem } from '../../../effects';
import Link, { useRouter, useSearchParams } from '../../../navigation';
import { hasRoute } from '../../../routes';
import { ADMIN_ONLY, useMagnusSession, WRITE_ROLES } from '../../../session';
import { TailscaleExpiryAlert } from '../shared/tailscale-alert';
import { listPendingBindings, readCredentialSummary, type PendingBinding } from '../node-credentials/api';
import { NodeCredentialsPanel } from '../node-credentials/fleet-panel';
import { NodeCredentialBadge } from '../node-credentials/node-credential';
import { AgentUpgradeDrawer } from './agent-upgrade';
import { NodeDangerOperations } from './danger-operations';
import { AssignRoleDrawer, EditNodeDrawer, RegisterNodeDrawer } from './node-actions';
import { diskSeverity, listAllNodes, nodeError, worstPersistentDisk, type NodeRow } from './nodes-api';
import { EnableSystemUpdates } from './enable-system-updates';

const TRANSIENT_POLL_MS = 5000;

export default function NodesPage() {
  const { can } = useMagnusSession();
  const canWrite = can(WRITE_ROLES);
  const canDelete = can(ADMIN_ONLY);
  const [transient, setTransient] = useState(false);
  const nodes = useMagnusResource((signal) => listAllNodes(signal), [], { pollMs: transient ? TRANSIENT_POLL_MS : undefined });
  const rows = nodes.data?.nodes;
  useEffect(() => setTransient(!!rows?.some((node) => node.status === 'PROVISIONING' || node.agent?.status === 'UPDATING')), [rows]);
  const updates = useMagnusResource((signal) => magnus.get('/nodes/system-updates/summary', systemUpdatesSummaryResponseSchema, { signal }), [], { pollMs: 30_000 });
  const tailscale = useMagnusResource((signal) => magnus.get('/nodes/tailscale/summary', tailscaleSummaryResponseSchema, { signal }));
  // Per-node credentials: a Magnus without them answers 404, read as null, and the panel stays away.
  const credentials = useMagnusResource((signal) => readCredentialSummary(signal), [], { enabled: canWrite });
  const credentialSummary = canWrite ? credentials.data : null;
  const pendingBindings = useMagnusResource((signal) => listPendingBindings({ signal }), [], { enabled: canDelete && !!credentialSummary });
  const router = useRouter();
  // The update banner links here with ?upgrade=agents. Closing clears it, so the same link opens it again.
  const upgradeLinked = useSearchParams().get('upgrade') === 'agents';
  const [upgradeOpen, setUpgradeOpen] = useState(upgradeLinked);
  useEffect(() => {
    if (upgradeLinked) setUpgradeOpen(true);
  }, [upgradeLinked]);
  const closeUpgrade = () => {
    setUpgradeOpen(false);
    if (upgradeLinked) router.replace('/nodes');
  };
  const [registerOpen, setRegisterOpen] = useState(false);
  const [editing, setEditing] = useState<NodeRow | null>(null);
  const [assigning, setAssigning] = useState<NodeRow | null>(null);
  const refreshAll = () => {
    void nodes.refresh();
    void updates.refresh();
    void tailscale.refresh();
    if (canWrite) void credentials.refresh();
    if (canDelete && credentialSummary) void pendingBindings.refresh();
  };
  const summary = updates.data?.data;
  const updatesNeeded = summary?.nodes.filter(({ systemUpdates }) =>
    systemUpdates?.supported && (systemUpdates.automaticUpdates === 'disabled' || systemUpdates.automaticUpdates === 'partial'));
  const updatesById = new Map(summary?.nodes.map((node) => [node.id, node.systemUpdates]));
  const tailscaleById = new Map(tailscale.data?.data.nodes.map((node) => [node.id, node.tailscale]));
  const list = rows ?? [];
  const showCredentials = list.some((node) => node.nodeCredential);
  const pendingByNode = new Map<string, PendingBinding>((pendingBindings.data ?? []).map((binding) => [binding.nodeId, binding]));
  return (
    <div className="page-stack">
      <PageItem>
        <PageHeader
          title="Nodes"
          eyebrow="Fleet"
          description="Manage your Magnus fleet nodes"
          status={list.length > 0 ? (
            <span className="flex items-center gap-3 text-xs text-text-muted">
              <span className="flex items-center gap-1.5"><StatusDot status="ONLINE" /><span className="num">{list.filter((node) => node.status === 'ONLINE').length}</span> online</span>
              <span className="flex items-center gap-1.5"><StatusDot status="OFFLINE" pulse={false} /><span className="num">{list.filter((node) => node.status === 'OFFLINE').length}</span> offline</span>
            </span>
          ) : undefined}
          actions={
            <>
              <Button size="sm" icon={<RefreshCw className="size-4" />} loading={nodes.refreshing} onClick={refreshAll}>Refresh</Button>
              <Button size="sm" icon={<ArrowUpCircle className="size-4" />} onClick={() => setUpgradeOpen(true)}>Upgrade agents</Button>
              {canWrite ? <Button size="sm" icon={<Plus className="size-4" />} onClick={() => setRegisterOpen(true)}>Register node</Button> : null}
            </>
          }
        />
      </PageItem>
      {tailscale.data ? <PageItem><TailscaleExpiryAlert summary={tailscale.data.data} showAction={false} /></PageItem> : null}
      {summary ? <PageItem><RuntimePanel nodes={summary.nodes} unavailable={Boolean(updates.error)} /></PageItem> : null}
      {!summary && updates.error ? <p role="status">Agent runtime reports unavailable.</p> : null}
      {summary ? (
        <PageItem>
          <FxPanel padding="sm" aria-label="System update readiness">
            <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
              <div className="col-span-2 flex items-center gap-3 xl:col-span-1">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-panel border border-accent bg-accent-soft text-accent"><RefreshCcwDot className="size-4" /></span>
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-xs font-medium text-text-muted">Auto-update coverage</p>
                  <p className="num m-0 mt-0.5 text-sm font-semibold">{summary.enabled} / {summary.reporting} enabled</p>
                  <FxMeter className="mt-1.5" value={summary.reporting > 0 ? (summary.enabled / summary.reporting) * 100 : null} tone={summary.reporting === 0 ? 'neutral' : summary.enabled === summary.reporting ? 'success' : 'warning'} label="Auto-update coverage" />
                </div>
              </div>
              <Figure className="col-span-2 xl:col-span-1" label="Action needed" value={summary.actionNeeded} tone={summary.actionNeeded ? 'warning' : 'success'}>
                {updatesNeeded?.length ? (
                  <ul className="m-0 grid min-w-0 flex-1 list-none gap-1 p-0" aria-label="Nodes that need automatic updates">
                    {updatesNeeded.map((node) => (
                      <EnableSystemUpdates key={node.id} node={node} canWrite={canWrite} refresh={updates.refresh} />
                    ))}
                  </ul>
                ) : null}
              </Figure>
              <Figure label="Waiting for a reboot" value={summary.rebootRequired} tone={summary.rebootRequired ? 'danger' : 'success'} icon={summary.rebootRequired ? <Power className="size-4" /> : undefined} />
              <Figure label="Reporting" value={`${summary.reporting} / ${summary.total}`} />
            </div>
          </FxPanel>
        </PageItem>
      ) : null}
      <PageItem>
        <FxPanel padding={rows && rows.length > 0 ? 'none' : 'md'} interactive={false}>
          {!rows ? (
            nodes.loading ? <LoadingRows rows={6} /> : <ResourceError error={nodes.error} title="Nodes could not be loaded" onRetry={() => void nodes.refresh()} />
          ) : rows.length === 0 ? (
            <EmptyState
              icon={<Server className="size-5" />}
              title="No nodes registered"
              message="Register your first Magnus node to get started."
              {...(canWrite ? { action: <Button size="sm" variant="primary" icon={<Plus className="size-4" />} onClick={() => setRegisterOpen(true)}>Register node</Button> } : {})}
            />
          ) : (
            <>
              {nodes.error ? <p role="alert" className="m-3 text-sm text-warning">Showing the last good list: {errorMessage(nodes.error)}</p> : null}
              <DataTable
                label="Fleet nodes"
                className="max-h-[70vh]"
                rows={rows}
                rowKey={(node) => node.id}
                rowClassName={() => 'fx-rail'}
                columns={nodeColumns({ updatesById, tailscaleById, pendingByNode, showCredentials, canWrite, onEdit: setEditing, onAssign: setAssigning })}
              />
            </>
          )}
        </FxPanel>
      </PageItem>
      {credentialSummary ? (
        <PageItem>
          <NodeCredentialsPanel
            summary={credentialSummary}
            pending={canDelete ? pendingBindings.data : undefined}
            pendingError={pendingBindings.error}
            canDecide={canDelete}
            onChanged={refreshAll}
          />
        </PageItem>
      ) : null}
      <AgentUpgradeDrawer open={upgradeOpen} onClose={closeUpgrade} onFinished={refreshAll} />
      <RegisterNodeDrawer open={registerOpen} onClose={() => setRegisterOpen(false)} onRegistered={refreshAll} />
      <EditNodeDrawer node={editing} onClose={() => setEditing(null)} onSaved={refreshAll} />
      <AssignRoleDrawer node={assigning} onClose={() => setAssigning(null)} onSaved={refreshAll} />
      {canDelete && list.length ? <NodeDangerOperations nodes={list} onUnenrolled={refreshAll} /> : null}
    </div>
  );
}

function Figure({ label, value, tone, icon, children, className }: {
  label: string;
  value: number | string;
  tone?: 'success' | 'warning' | 'danger';
  icon?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  const color = tone === 'danger' ? 'glow-text-danger text-danger' : tone === 'warning' ? 'glow-text-warning text-warning' : tone === 'success' ? 'text-success' : '';
  return (
    <div className={className}>
      <p className="m-0 text-xs font-medium text-text-muted">{label}</p>
      <div className="mt-1 flex items-start gap-3">
        <p className={cn('num m-0 flex shrink-0 items-center gap-1.5 text-lg font-bold', color)}>{icon}{value}</p>
        {children}
      </div>
    </div>
  );
}

type Updates = { automaticUpdates: string; rebootRequired: boolean } | null;
type Tailscale = { keyExpiry: string | null; expiryEnabled: boolean; expired: boolean; daysRemaining: number | null; requiresRenewal: boolean } | null;

function UpdatesBadge({ updates }: { updates: Updates }) {
  if (!updates) return <Badge>awaiting agent</Badge>;
  if (updates.rebootRequired) return <Badge tone="danger">reboot required</Badge>;
  if (updates.automaticUpdates === 'enabled') return <Badge tone="success">automatic</Badge>;
  if (updates.automaticUpdates === 'unsupported') return <Badge>unsupported</Badge>;
  return <Badge tone="warning">enable updates</Badge>;
}
function TailscaleBadge({ tailscale }: { tailscale: Tailscale }) {
  if (!tailscale) return <Badge>awaiting agent</Badge>;
  if (!tailscale.expiryEnabled) return <Badge tone="success">no expiry</Badge>;
  if (tailscale.expired) return <Badge tone="danger">expired</Badge>;
  if (tailscale.daysRemaining === null) return <Badge>unknown</Badge>;
  return <Badge tone={tailscale.requiresRenewal ? 'warning' : 'success'}>{tailscale.daysRemaining}d</Badge>;
}

const failureOf = (node: NodeRow) => (node.status === 'DEGRADED' || node.agent?.status === 'ERROR' ? nodeError(node.metadata) : null);

/** The columns of the fleet table. The web terminal is on node detail, so a row offers no terminal control. */
function nodeColumns({ updatesById, tailscaleById, pendingByNode, showCredentials, canWrite, onEdit, onAssign }: {
  updatesById: Map<string, Updates>;
  tailscaleById: Map<string, Tailscale>;
  pendingByNode: Map<string, PendingBinding>;
  showCredentials: boolean;
  canWrite: boolean;
  onEdit: (node: NodeRow) => void;
  onAssign: (node: NodeRow) => void;
}): Array<DataTableColumn<NodeRow>> {
  return [
    {
      key: 'name',
      header: 'Name',
      cell: (node) => (
        <div className="flex items-center gap-2 whitespace-nowrap">
          <StatusDot status={node.status} />
          {hasRoute(`/nodes/${node.id}`) ? <Link href={`/nodes/${segment(node.id)}`} className="font-medium">{node.name}</Link> : <span className="font-medium">{node.name}</span>}
        </div>
      ),
      sort: sortBy((node) => node.name),
    },
    { key: 'host', header: 'Host', className: 'whitespace-nowrap text-text-muted', cell: (node) => node.hostname, sort: sortBy((node) => node.hostname) },
    { key: 'address', header: 'Address', className: 'num whitespace-nowrap text-text-muted', cell: (node) => `${node.ipAddress}:${node.port}`, sort: sortBy((node) => node.ipAddress) },
    {
      key: 'status',
      header: 'Status',
      cell: (node) => {
        const failure = failureOf(node);
        const blocked = node.upgradeReadiness?.status === 'not-ready' ? node.upgradeReadiness.problems : null;
        return (
          <div className="flex items-center gap-1.5">
            <Badge tone={statusTone(node.status)}>{node.status}</Badge>
            {failure ? <span title={`${failure.label}: ${failure.message}`} className="inline-flex"><AlertCircle aria-label={failure.label} className="size-4 cursor-help text-danger" /></span> : null}
            {node.status === 'PROVISIONING' ? <Loader2 aria-hidden="true" className="size-4 animate-spin text-info" /> : null}
            {blocked ? <span title={blocked.map((problem) => `${problem.code}: ${problem.detail}. ${problem.remedy}`).join('\n')}><Badge tone="warning"><AlertTriangle aria-hidden="true" className="mr-1 inline size-3" />Upgrade blocked ({blocked.length})</Badge></span> : null}
          </div>
        );
      },
      sort: sortBy((node) => node.status),
    },
    {
      key: 'agent',
      header: 'Agent',
      className: 'whitespace-nowrap text-text-muted',
      cell: (node) => (
        <>
          {node.agent ? `v${node.agent.version}` : '—'}
          {node.agent?.status === 'UPDATING' ? <Loader2 aria-hidden="true" className="ml-1.5 inline size-3 animate-spin text-info" /> : null}
        </>
      ),
      sort: sortBy((node) => node.agent?.version),
    },
    ...(showCredentials ? [{
      key: 'credential',
      header: 'Node key',
      className: 'whitespace-nowrap',
      cell: (node: NodeRow) => (node.nodeCredential ? <NodeCredentialBadge credential={node.nodeCredential} pending={pendingByNode.get(node.id) ?? null} /> : <span className="text-text-muted">—</span>),
    }] : []),
    {
      key: 'role',
      header: 'Role',
      cell: (node) => canWrite ? (
        <button type="button" className="role-chip role-chip--button whitespace-nowrap" title={node.role ? 'Change role' : 'Assign a role'} onClick={() => onAssign(node)}>
          {node.role ? <><ShieldCheck aria-hidden="true" className="mr-1 inline size-3" />{node.role.name}</> : 'Assign'}
        </button>
      ) : node.role ? <span className="role-chip whitespace-nowrap">{node.role.name}</span> : <span className="text-text-muted">—</span>,
      sort: sortBy((node) => node.role?.name),
    },
    {
      key: 'cpu',
      header: 'CPU',
      className: 'text-text-muted',
      cell: (node) => (node.health ? <FxMeter value={node.health.cpuUsagePercent} label={`${node.name} CPU`} valueLabel={`${node.health.cpuUsagePercent.toFixed(1)}%`} className="w-28" /> : '—'),
      sort: sortBy((node) => node.health?.cpuUsagePercent),
    },
    {
      key: 'memory',
      header: 'Memory',
      className: 'text-text-muted',
      cell: (node) => node.health ? (
        <div className="w-36">
          <FxMeter value={node.health.memoryPercent} label={`${node.name} memory`} />
          <span className="num mt-0.5 block text-xs text-text-muted">{(node.health.memoryUsedBytes / 1024 ** 3).toFixed(1)} / {(node.health.memoryTotalBytes / 1024 ** 3).toFixed(1)} GB</span>
        </div>
      ) : '—',
      sort: sortBy((node) => node.health?.memoryPercent),
    },
    {
      key: 'disk',
      header: 'Persistent disk',
      cell: (node) => {
        const disk = worstPersistentDisk(node.health?.disks);
        const severity = disk ? diskSeverity(disk.usagePercent) : null;
        return disk ? (
          <span className="flex w-36 flex-col gap-0.5" title={`${disk.mountPoint} filesystem is ${disk.usagePercent}% used${severity === 'normal' ? '' : ', a disk usage anomaly'}`}>
            <FxMeter value={disk.usagePercent} tone={severity === 'critical' ? 'danger' : severity === 'warning' ? 'warning' : 'success'} label={`${node.name} ${disk.mountPoint} disk`} valueLabel={`${disk.usagePercent.toFixed(0)}%`} glow={severity !== 'normal'} />
            <span className="flex items-center gap-1 text-xs text-text-muted">
              {severity !== 'normal' ? <AlertTriangle aria-label={`${severity} disk usage anomaly`} className={severity === 'critical' ? 'size-3 text-danger' : 'size-3 text-warning'} /> : null}
              {disk.mountPoint}
            </span>
          </span>
        ) : <span className="text-text-muted">—</span>;
      },
      sort: sortBy((node) => worstPersistentDisk(node.health?.disks)?.usagePercent),
    },
    { key: 'updates', header: 'Updates', cell: (node) => <UpdatesBadge updates={updatesById.get(node.id) ?? null} /> },
    {
      key: 'tailscale',
      header: 'Tailscale key',
      cell: (node) => {
        const tailscale = tailscaleById.get(node.id) ?? null;
        return <span title={tailscale?.keyExpiry ? `Expires ${tailscale.keyExpiry}` : undefined}><TailscaleBadge tailscale={tailscale} /></span>;
      },
      sort: sortBy((node) => tailscaleById.get(node.id)?.daysRemaining),
    },
    { key: 'heartbeat', header: 'Last heartbeat', className: 'num whitespace-nowrap text-text-muted', cell: (node) => relativeTime(node.lastHeartbeatAt), sort: sortBy((node) => sortTime(node.lastHeartbeatAt)) },
    ...(canWrite ? [{
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      cell: (node: NodeRow) => <IconButton label={`Edit ${node.name}`} icon={<Pencil className="size-4" />} onClick={() => onEdit(node)} />,
    }] : []),
  ];
}
