import { ActorsPage } from '../../pages/actors';
import { useState } from 'react';
import { Button, DataTable, Field, PageHeader, Panel, Select } from '@ui';
import { adminApi } from '@lib/api';
import { can } from '@lib/permissions';
import type { ScreenProps } from '@lib/route-table';
import { useMagnusResource } from '../magnus/api/use-resource';
import { listAgentServers, operatorAccess, readAgentAccess, type AgentServer } from './api';

function Assignments({ server }: { server: AgentServer }) {
  const [cursor, setCursor] = useState<string | null>(null);
  const access = useMagnusResource(signal => readAgentAccess(server, cursor, signal), [cursor], { pollMs: 30000 });
  const roles = useMagnusResource(() => adminApi.iamRoles(), []);
  const operator = useMagnusResource(signal => operatorAccess(server, signal), [], { pollMs: 30000 });
  const page = access.error ? undefined : access.data;
  const grants = !operator.error && page ? operator.data : undefined;
  const permitted = (permission: string) => grants?.includes(permission) || grants?.includes('*');
  const keys = server.products.includes('emberpath') && permitted('router:keys:read');
  const memory = server.products.includes('hivemem') && permitted('hivemem:admin:all');
  return <>
    <Panel title={server.id}>
      <p>Explicit roles on this server. Product records are managed on the Agent server. Their relationship to a subject is unknown until verified there.</p>
      {page?.accessMode === 'tenant-wide' ? <p>Tenant-wide access is enabled. This list shows explicit assignments only.</p> : null}
      <DataTable label="Assigned identities" rows={page?.assignments} loading={access.loading}
        error={access.error} errorTitle="Could not load role assignments" onRetry={() => void access.refresh()}
        empty="No explicit assignments on this page" rowKey={row => JSON.stringify([row.userId, row.roleId])}
        columns={[
          { key: 'subject', header: 'Oathweave subject', cell: row => <code>{row.userId}</code> },
          { key: 'role', header: 'Role', cell: row => roles.data?.roles.find(role => role.id === row.roleId)?.label ?? row.roleId },
        ]} />
      {cursor && <Button onClick={() => setCursor(null)}>First page</Button>}
      {page?.nextCursor && <Button onClick={() => setCursor(page.nextCursor)}>Next page</Button>}
    </Panel>
    <Panel title="Your access to product records">
      {keys && <a href={new URL('/?page=keys', server.origin).href} target="_blank" rel="noopener noreferrer">Open Emberpath keys</a>}
      {memory && <a href={new URL('/?page=memories', server.origin).href} target="_blank" rel="noopener noreferrer">Open HiveMem</a>}
      {!keys && !memory && <p>{operator.loading ? 'Checking access…' : 'No verified access to keys or memory on this server.'}</p>}
    </Panel>
  </>;
}

export function OpsActorsPage({ currentUser }: ScreenProps) {
  const readable = can(currentUser, 'iam:clients:read') && can(currentUser, 'iam:roles:read');
  const [id, setId] = useState('');
  const directory = useMagnusResource(listAgentServers, [], { enabled: readable, pollMs: 30000 });
  const active = directory.error ? [] : directory.data?.filter(server => server.status === 'active') ?? [];
  const selected = active.find(server => server.id === id);
  const enrollment = selected && selected.products.includes('emberpath') && selected.products.includes('hivemem') &&
    can(currentUser, 'iam:sa:read');
  return <div className="page-stack">
    <PageHeader title="Actors" description="Manage identities in Oathweave and assignments in Agent servers → Access. Use Magnus → New Agent to create a profile."
      actions={readable ? <Button onClick={() => void directory.refresh()}>Refresh</Button> : undefined} />
    {!readable ? <p role="status">Reading actors requires permission to list Agent servers and roles.</p>
      : directory.error ? <p role="alert">Agent directory unavailable. Refresh to retry.</p>
      : directory.loading ? <p>Loading Agent servers…</p>
      : !active.length ? <p>No active Agent servers.</p>
      : <Field label="Agent server"><Select value={selected?.id ?? ''} onChange={setId}
        options={[{ value: '', label: 'Select an active server' }, ...active.map(server => ({ value: server.id, label: server.id }))]} /></Field>}
    {readable && selected && enrollment &&
      <ActorsPage key={JSON.stringify([currentUser?.id, currentUser?.permissions, selected.id, selected.origin, selected.keyFingerprint])}
        currentUser={currentUser} serverId={selected.id} />}
    {readable && selected && <Assignments key={JSON.stringify([currentUser?.id, selected.id, selected.origin, selected.keyFingerprint])} server={selected} />}
  </div>;
}
