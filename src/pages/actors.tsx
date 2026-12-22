import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, Drawer, EmptyState, Field, JsonBlock, Panel, Select, StatCard, TextArea, TextInput, PageHeader, useConfirm, DataTable, sortBy, sortTime } from '../components/ui';
import { useToast } from '../components/toast';
import { Icon } from '../components/icons';
import { adminApi, ApiError, createEnrollmentApi } from '../lib/api';
import { can } from '../lib/permissions';
import type { AdminUser } from '../lib/types';
import { formatTime, relativeTime } from '../lib/format';
import { enrollmentInstallationId, selectEnrollmentInstallation } from '../lib/runtime';
import { describeApiError } from '@lib/api-error';
import type { EnrollmentInventory, EnrollmentResult, LegacyEnrollmentReceipt } from '@contracts/oathweave-browser.generated';

type Actor = EnrollmentInventory['data'][number];
type Receipt = EnrollmentResult | (LegacyEnrollmentReceipt & { ok: true });

function splitList(value: string): string[] {
  return value
    .split(/[\n,]+/u)
    .map((entry) => entry.trim())
    .filter(Boolean);
}

export function ActorsPage({ currentUser, serverId }: { currentUser: AdminUser | null; serverId?: string }) {
  const [installationId, setInstallationId] = useState<string | undefined>(() => {
    if (serverId) return serverId;
    const requested = new URLSearchParams(location.search).get('installation');
    return requested && /^[a-z0-9][a-z0-9-]{0,63}$/.test(requested) ? requested : enrollmentInstallationId();
  });
  const [installations, setInstallations] = useState<string[] | null>(null);
  const client = useMemo(() => createEnrollmentApi(installationId), [installationId]);
  const allowed = !!installationId && !!installations?.includes(installationId);
  const [enrollments, setEnrollments] = useState<Actor[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const refreshGeneration = useRef(0);
  const canRead = can(currentUser, 'iam:sa:read');
  useEffect(() => {
    if (!canRead) return;
    let active = true;
    void adminApi.hiveActorInstallations().then(result => {
      if (!active) return;
      setInstallations(result.installations);
      if (!installationId && result.installations.length === 1) setInstallationId(result.installations[0]);
    }).catch(error => { if (active) setLoadError(describeApiError(error, 'Installation namespaces are unavailable')); });
    return () => { active = false; };
  }, [canRead, currentUser?.id]);
  useEffect(() => { if (!serverId && allowed) selectEnrollmentInstallation(installationId); }, [serverId, installationId, allowed]);
  const refresh = useCallback(async () => {
    if (!canRead || !allowed) { setEnrollments([]); return; }
    const generation = ++refreshGeneration.current;
    setLoading(true); setLoadError(null);
    try { const result = await client.hiveActors(); if (generation === refreshGeneration.current) setEnrollments(result.data); }
    catch (error) { if (generation === refreshGeneration.current) setLoadError(describeApiError(error, 'Identity enrollment APIs are unavailable')); }
    finally { if (generation === refreshGeneration.current) setLoading(false); }
  }, [canRead, currentUser?.id, client, allowed]);
  useEffect(() => { void refresh(); }, [refresh]);
  const toast = useToast();
  const [selectedId, setSelectedId] = useState<string | null>(() => serverId ? null : new URLSearchParams(location.search).get('actor'));
  const selected = enrollments.find((actor) => actor.id === selectedId) ?? null;
  useEffect(() => {
    if (serverId) return;
    const restore = () => setSelectedId(new URLSearchParams(location.search).get('actor'));
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, []);
  function setSelected(actor: Actor | null) {
    setSelectedId(actor?.id ?? null);
    if (serverId) return;
    const url = new URL(location.href);
    if (actor) url.searchParams.set('actor', actor.id); else url.searchParams.delete('actor');
    history.replaceState(null, '', url);
  }
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmAction, confirmDialog] = useConfirm();
  const [actionResult, setActionResult] = useState<Receipt | null>(null);
  const [createForm, setCreateForm] = useState({
    agentId: '',
    displayName: '',
    description: '',
    iamClientId: 'hive-router',
    roleIds: '',
    scopes: 'memories:read, memories:write, sessions:read, sessions:write, context:read, agents:read, workspaces:read, queue:read',
    hostLabel: location.hostname,
    workspaceId: serverId ? '' : 'default',
    owningProject: '',
    expiresHours: '24',
    allowedIps: '',
  });
  const counts = useMemo(() => {
    return enrollments.reduce<Record<string, number>>((acc, actor) => {
      for (const source of actor.sources) acc[source] = (acc[source] ?? 0) + 1;
      return acc;
    }, {});
  }, [enrollments]);
  const canWriteActors = allowed && !loadError && !loading && !busy && can(currentUser, 'iam:sa:write');
  const workspace = createForm.workspaceId.trim();
  const existing = serverId && enrollments.find(actor => actor.id === createForm.agentId.trim());
  const canCreate = canWriteActors && !existing && !!createForm.agentId.trim() && !!createForm.displayName.trim()
    && !!createForm.iamClientId.trim() && /^[a-z0-9_-]{1,100}$/.test(workspace);
  const pending = ['pending', 'partial'].includes(selected?.latestOperation?.status ?? '');
  useEffect(() => { setActionResult(null); }, [currentUser?.id, installationId]);
  function operationStorage(actorId: string, action: string): string { return `hive.actor.operation:${installationId}:${actorId}:${action}`; }
  async function recoverOrResume(actor: Actor, resume: boolean) {
    if (!actor.latestOperation) return;
    setBusy('resume-' + actor.id);
    try {
      setActionResult(await (resume ? client.resumeHiveActor(actor.id, actor.latestOperation.id) : client.recoverHiveActorOperation(actor.id, actor.latestOperation.id)));
      await refresh();
    } catch (error) { toast.error(resume ? 'Resume refused' : 'Recovery refused', describeApiError(error, 'Inspect the owning product before retrying')); }
    finally { setBusy(null); }
  }
  async function recoverLegacy(actor: Actor) {
    setBusy('recover-' + actor.id);
    try { setActionResult({ ok: true, ...await client.recoverLegacyActorReceipt(actor.id) }); }
    catch (error) { toast.error('Legacy receipt unavailable', describeApiError(error, 'Inspect retained recovery evidence')); }
    finally { setBusy(null); }
  }

  async function runLifecycle(action: 'disable' | 'rotate', actor: Actor) {
    if (action === 'disable' && !(await confirmAction({ title: 'Disable actor', message: `Disable ${actor.label} across linked Hive services?`, confirmLabel: 'Disable' }))) return;
    setBusy(`${action}-${actor.id}`);
    try {
      const storageKey = operationStorage(actor.id, action);
      const operationId = sessionStorage.getItem(storageKey) ?? crypto.randomUUID();
      sessionStorage.setItem(storageKey, operationId);
      const body = { operationId };
      const response = action === 'disable'
        ? await client.disableHiveActor(actor.id, body)
        : await client.rotateHiveActor(actor.id, body);
      setActionResult(response);
      if (action === 'disable' && response.ok) {
        sessionStorage.removeItem(storageKey);
        sessionStorage.removeItem(operationStorage(actor.id, 'rotate'));
      }
      if (response.ok) toast.success(action === 'disable' ? 'Actor disabled' : 'Actor rotated', actor.label);
      else toast.error('Actor operation partially completed', typeof response.remediation === 'string' ? response.remediation : 'Inspect the step results before retrying.');
      await refresh();
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 410) sessionStorage.removeItem(operationStorage(actor.id, action));
      toast.error(action === 'disable' ? 'Disable failed' : 'Rotate failed', describeApiError(caught, 'Actor lifecycle request failed'));
    } finally {
      setBusy(null);
    }
  }

  async function acknowledgeLatest() {
    if (!actionResult) return;
    await client.acknowledgeHiveActorReceipt(actionResult.actorId, 'operationId' in actionResult ? actionResult.operationId : undefined);
    if ('action' in actionResult) sessionStorage.removeItem(operationStorage(actionResult.actorId, actionResult.action));
    setActionResult(null);
  }

  async function containLatest() {
    if (!actionResult) return;
    if (!(await confirmAction({ title: 'Contain partial actor', message: 'Disable all linked resources for this partial actor? Records and content are retained.', confirmLabel: 'Disable' }))) return;
    const storageKey = operationStorage(actionResult.actorId, 'disable');
    const operationId = 'action' in actionResult && actionResult.action === 'disable'
      ? actionResult.operationId : sessionStorage.getItem(storageKey) ?? crypto.randomUUID();
    sessionStorage.setItem(storageKey, operationId);
    const response = await client.disableHiveActor(actionResult.actorId, { operationId });
    setActionResult(response);
    if (response.ok) { sessionStorage.removeItem(storageKey); sessionStorage.removeItem(operationStorage(actionResult.actorId, 'rotate')); toast.success('Partial actor contained'); }
    else toast.error('Containment partially completed', 'Retry Disable to finish the remaining steps.');
    await refresh();
  }

  async function createActor() {
    if (!canCreate) return;
    setActionResult(null);
    setBusy('create');
    try {
      const description = createForm.description.trim();
      const hostLabel = serverId ? '' : createForm.hostLabel.trim();
      const payload = {
        agentId: createForm.agentId.trim(),
        displayName: createForm.displayName.trim(),
        // The request contract still requires a client identifier. Linked enrollment
        // issues only Emberpath and HiveMem credentials and cannot assign IAM roles.
        iamClientId: createForm.iamClientId.trim(),
        roleIds: serverId ? [] : splitList(createForm.roleIds),
        scopes: splitList(createForm.scopes),
        allowedIps: serverId ? [] : splitList(createForm.allowedIps),
        workspaceId: workspace,
        owningProject: createForm.owningProject,
        expiresHours: Number(createForm.expiresHours),
        ...(description ? { description } : {}),
        ...(hostLabel ? { hostLabel } : {}),
      };
      const response = await client.createHiveActor(payload);
      setActionResult(response);
      if (response.ok) toast.success('Actor created', createForm.displayName || createForm.agentId);
      else toast.error('Actor partially created', typeof response.remediation === 'string' ? response.remediation : 'Inspect the step results before retrying.');
      if (response.ok) setCreateForm((current) => ({ ...current, agentId: '', displayName: '', description: '', hostLabel: '', allowedIps: '' }));
      await refresh();
    } catch (caught) {
      // A lost response can follow a committed operation. Read the inventory before
      // offering another action and leave resumption to the operator.
      toast.error('Create not confirmed', describeApiError(caught, 'Check the actor inventory before retrying.'));
      await refresh();
    } finally {
      setBusy(null);
    }
  }

  if (serverId && !allowed) return <Panel title="Identity enrollment">
    {loadError ? <p role="alert">{loadError}</p> :
      <p role="status">{installations ? 'Enrollment is unavailable for this server.' : 'Checking enrollment access…'}</p>}
  </Panel>;

  return (
    <>
      {confirmDialog}
      {serverId ? <Panel title="Identity enrollment"><p>Technical identities on <strong>{serverId}</strong></p>
        <Button disabled={!!busy || loading} onClick={() => void refresh()}>Refresh identities</Button></Panel> :
      <PageHeader
        title="Identity enrollment"
        description="Oathweave coordinates explicitly linked technical identities. Each product owns its credentials and permissions."
        actions={<Button variant="ghost" icon={<Icon.Refresh className="btn-ico" />} loading={loading} onClick={() => void refresh()}>
          Refresh
        </Button>}
      />}
      {!canRead && <Panel title="Access unavailable"><p>Your Oathweave account needs identity inventory permission.</p></Panel>}
      {loadError && <Panel title="Identity enrollment unavailable"><p role="alert">{loadError}</p><p>Configure the owning product APIs or inspect installation health before retrying.</p></Panel>}
      {!serverId && installations && installations.length > 0 && <Panel title="Installation"><Field label="Independent installation" hint="Select the exact namespace. Product accounts, operation IDs and recovery receipts stay separate."><Select disabled={!!busy} value={installationId ?? ''} options={[{ value: '', label: 'Select an installation' }, ...installations.map(id => ({ value: id, label: id }))]} onChange={value => {
        if (!value) return;
        refreshGeneration.current++;
        selectEnrollmentInstallation(value); setInstallationId(value); setEnrollments([]); setSelected(null); setActionResult(null);
        const url = new URL(location.href); url.searchParams.set('installation', value); history.replaceState(null, '', url);
      }} /></Field></Panel>}
      {installations?.length === 0 && <Panel title="Enrollment unconfigured"><p>No product enrollment APIs are configured for your authorized installations.</p></Panel>}

      <div className="page-grid--4">
        <StatCard label="Actors" value={enrollments.length} sub="linked identities" tone="accent" />
        <StatCard label="IAM" value={counts.iam ?? 0} sub="service accounts" tone="accent" />
        <StatCard label="Router" value={counts.router ?? 0} sub="client keys" tone="accent" />
        <StatCard label="Memory" value={counts.memory ?? 0} sub="registered agents" tone="accent" />
      </div>

      <Panel title="Create Technical Actor" eyebrow={serverId ? 'Emberpath + HiveMem' : 'IAM + Router + Memory'}>
        <div className="form-grid">
          <Field label="Agent ID"><TextInput value={createForm.agentId} onChange={(agentId) => setCreateForm((current) => ({ ...current, agentId }))} placeholder="memory-host-agent" /></Field>
          <Field label="Workspace" hint={serverId ? 'Enter an existing HiveMem workspace ID that you administer on this server.' : ''}>
            <TextInput required value={createForm.workspaceId} onChange={(workspaceId) => setCreateForm((current) => ({ ...current, workspaceId }))} />
          </Field>
          {!serverId && <Field label="Owning project"><TextInput value={createForm.owningProject} onChange={(owningProject) => setCreateForm((current) => ({ ...current, owningProject }))} /></Field>}
          <Field label="Credential lifetime (hours)"><TextInput value={createForm.expiresHours} onChange={(expiresHours) => setCreateForm((current) => ({ ...current, expiresHours }))} /></Field>
          <Field label="Display name"><TextInput value={createForm.displayName} onChange={(displayName) => setCreateForm((current) => ({ ...current, displayName }))} placeholder="memory-host Hermes" /></Field>
          {!serverId && <Field label="IAM client ID"><TextInput value={createForm.iamClientId} onChange={(iamClientId) => setCreateForm((current) => ({ ...current, iamClientId }))} /></Field>}
          {!serverId && <Field label="Host label"><TextInput value={createForm.hostLabel} onChange={(hostLabel) => setCreateForm((current) => ({ ...current, hostLabel }))} placeholder="memory-host" /></Field>}
          {!serverId && <Field label="Role IDs" hint="Comma or newline separated"><TextArea rows={3} value={createForm.roleIds} onChange={(roleIds) => setCreateForm((current) => ({ ...current, roleIds }))} /></Field>}
          <Field label="Memory permissions" hint="Explicit non-admin permissions; model credentials use Emberpath's native inference policy"><TextArea rows={3} value={createForm.scopes} onChange={(scopes) => setCreateForm((current) => ({ ...current, scopes }))} /></Field>
          {!serverId && <Field label="Allowed IPs" hint="Comma or newline separated IPv4 addresses"><TextArea rows={3} value={createForm.allowedIps} onChange={(allowedIps) => setCreateForm((current) => ({ ...current, allowedIps }))} /></Field>}
          <Field label="Description"><TextArea rows={3} value={createForm.description} onChange={(description) => setCreateForm((current) => ({ ...current, description }))} /></Field>
        </div>
        {serverId && workspace === 'default' && <p role="status">
          Use default only if it has an explicit workspace record that you administer. Otherwise HiveMem will refuse enrollment after Emberpath creates a key.
        </p>}
        {existing && <p role="status">This agent ID already exists on this server. Review its operation before continuing.</p>}
        <div className="panel-actions">
          {existing && <Button onClick={() => setSelected(existing)}>Review existing actor</Button>}
          <Button variant="primary" icon={<Icon.Plus className="btn-ico" />} loading={busy === 'create'} disabled={!canCreate} onClick={() => void createActor()}>
            Create actor
          </Button>
        </div>
        {actionResult?.secrets ? (
          <div className="json-stack">
            <p className="panel-eyebrow">Latest one-time secrets and steps</p>
            <JsonBlock value={actionResult} />
            <Button variant="ghost" disabled={!canWriteActors || !actionResult.ok} onClick={() => { void acknowledgeLatest().catch((error: unknown) => toast.error(describeApiError(error, 'Acknowledgement failed'))); }}>I have saved these credentials</Button>
            {!actionResult.ok && <Button variant="danger" disabled={!canWriteActors} onClick={() => { void containLatest().catch((error: unknown) => toast.error(describeApiError(error, 'Containment failed'))); }}>Contain partial actor</Button>}
          </div>
        ) : null}
      </Panel>

      <Panel title="Actor Graph" eyebrow={`${enrollments.length} records`}>
        {enrollments.length === 0 ? (
          <EmptyState icon={<Icon.Key width={34} height={34} />} message="No technical identities have been explicitly enrolled or migrated into this installation." />
        ) : (
          <DataTable<Actor>
            label="Actor graph"
            rows={enrollments}
            rowKey={(actor) => actor.id}
            onRowClick={setSelected}
            rowFocus={false}
            columns={[
              { key: 'actor', header: 'Actor', className: 'cell-strong', cell: (actor) => <Button variant="ghost" onClick={() => setSelected(actor)}>{actor.label}</Button>, sort: sortBy((actor) => actor.label) },
              { key: 'kind', header: 'Kind', cell: () => <Badge tone="neutral" dot>Service Account</Badge> },
              { key: 'sources', header: 'Sources', className: 'cell-mono', cell: (actor) => actor.sources.join(', '), sort: sortBy((actor) => actor.sources.join(', ')) },
              { key: 'capabilities', header: 'Capabilities', cell: (actor) => actor.capabilities.slice(0, 3).join(', ') || 'standard' },
              {
                key: 'activity',
                header: 'Last Activity',
                className: 'cell-mono',
                cell: (actor) => <span title={actor.lastActivityAt ? formatTime(actor.lastActivityAt) : undefined}>{actor.lastActivityAt ? relativeTime(actor.lastActivityAt) : 'unknown'}</span>,
                sort: sortBy((actor) => sortTime(actor.lastActivityAt)),
              },
              { key: 'links', header: 'Links', className: 'cell-mono', cell: (actor) => actor.linkedResourceCount, sort: sortBy((actor) => actor.linkedResourceCount) },
            ]}
          />
        )}
      </Panel>

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        eyebrow="Service Account"
        title={selected?.label ?? ''}
        footer={selected ? (
          <div className="inline-actions justify-end">
            <Button variant="ghost" onClick={() => setSelected(null)}>Close</Button>
            {selected.latestOperation && <Button variant="ghost" disabled={!canWriteActors} onClick={() => void recoverOrResume(selected, false)}>Recover receipt</Button>}
            {selected.legacyReceiptAvailable && <Button variant="ghost" disabled={!canWriteActors} onClick={() => void recoverLegacy(selected)}>Legacy enrollment receipt</Button>}
            {pending && <Button variant="ghost" loading={busy === 'resume-' + selected.id} disabled={!canWriteActors} onClick={() => void recoverOrResume(selected, true)}>Resume operation</Button>}
            <Button variant="ghost" loading={busy === `rotate-${selected.id}`} disabled={!canWriteActors || pending || !selected.capabilities.includes('credential:rotate')} onClick={() => void runLifecycle('rotate', selected)}>Rotate</Button>
            <Button variant="danger" loading={busy === `disable-${selected.id}`} disabled={!canWriteActors || !selected.capabilities.includes('credential:disable')} onClick={() => void runLifecycle('disable', selected)}>Disable</Button>
          </div>
        ) : <Button variant="ghost" onClick={() => setSelected(null)}>Close</Button>}
      >
        {selected ? (
          <>
            <div className="kv-list">
              <div className="kv-row"><span>Status</span><span>{selected.status}</span></div>
              <div className="kv-row"><span>Enrollment</span><span>{selected.enrollmentStatus}</span></div>
              {selected.credentialExpiresAt && <div className="kv-row"><span>Credential deadline</span><span>{formatTime(selected.credentialExpiresAt)}</span></div>}
              <div className="kv-row"><span>Sources</span><span>{selected.sources.join(', ')}</span></div>
              <div className="kv-row"><span>Links</span><span className="cell-mono">{selected.linkedResourceCount}</span></div>
              <div className="kv-row"><span>Last Activity</span><span className="cell-mono">{selected.lastActivityAt ? formatTime(selected.lastActivityAt) : 'unknown'}</span></div>
            </div>
            {(selected.enrollmentStatus === 'migration-review' || selected.latestOperation?.status === 'migration-review') && <p role="status">This legacy operation has an unknown outcome. Capture any unexpired receipt, inspect the recorded product resources, and explicitly contain incomplete enrollment before issuing new credentials.</p>}
            <p className="panel-eyebrow mt-5">Identifiers</p>
            <JsonBlock value={selected.identifiers} />
            <p className="panel-eyebrow mt-5">Capabilities</p>
            <JsonBlock value={selected.capabilities} />
            {actionResult?.actorId === selected.id ? (
              <>
                <p className="panel-eyebrow mt-5">Latest Lifecycle Result</p>
                <JsonBlock value={actionResult} />
              </>
            ) : null}
          </>
        ) : null}
      </Drawer>
    </>
  );
}
