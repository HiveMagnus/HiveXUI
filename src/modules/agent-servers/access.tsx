import { useState } from 'react';
import { Button, ConfirmDialog, Drawer, Field, ResourceError, Select, TextInput } from '@ui';
import { adminApi } from '@lib/api';
import { describeApiError } from '@lib/api-error';
import { useMagnusResource } from '../magnus/api/use-resource';
import { readAgentAccess, saveAgentRole, saveAccessMode, type AccessMode, type AgentServer, type Assignment } from './api';

export function AgentServerAccess({ server, writable, usersReadable, close }: {
  server: AgentServer;
  writable: boolean;
  usersReadable: boolean;
  close: () => void;
}) {
  const [cursor, setCursor] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [userId, setUserId] = useState('');
  const [roleId, setRoleId] = useState('');
  const [removing, setRemoving] = useState<Assignment | null>(null);
  const [mode, setMode] = useState<AccessMode | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const access = useMagnusResource(signal => readAgentAccess(server, cursor, signal), [server.id, cursor]);
  const roles = useMagnusResource(() => adminApi.iamRoles(), []);
  const users = useMagnusResource(() => adminApi.iamUsers({ search: query, limit: 30 }), [query],
    { enabled: writable && usersReadable && query.length >= 2 });

  async function save(assignment: Assignment, remove = false) {
    if (!writable || busy) return;
    setBusy(true);
    setFailure(null);
    try {
      await saveAgentRole(server, assignment, remove);
      setRemoving(null);
      setUserId('');
      setRoleId('');
      await access.refresh();
    } catch (error) {
      setFailure(describeApiError(error, 'Could not change access'));
    } finally {
      setBusy(false);
    }
  }

  async function changeMode() {
    if (!writable || busy || !mode || !access.data || access.error) return;
    setBusy(true);
    setFailure(null);
    try {
      await saveAccessMode(server, mode);
      setMode(null);
      await access.refresh();
    } catch (error) {
      setFailure(describeApiError(error, 'Could not change the access mode'));
    } finally {
      setBusy(false);
    }
  }

  const roleName = (id: string) => roles.data?.roles.find(role => role.id === id)?.label ?? id;
  return (
    <Drawer open title={`Access to ${server.id}`} onClose={() => { if (!busy) close(); }}
      footer={<Button disabled={busy} onClick={close}>Done</Button>}>
      {access.loading ? <p role="status">Loading role assignments…</p> : null}
      {access.error ? <ResourceError error={access.error} title="Could not load access" onRetry={() => void access.refresh()} /> : null}
      {roles.error ? <ResourceError error={roles.error} title="Could not load roles" onRetry={() => void roles.refresh()} /> : null}
      {access.data ? <>
        <p>{access.data.accessMode === 'explicit' ? 'Only users with an assignment can sign in.' : 'Tenant-wide access is enabled for this server.'}</p>
        {writable && !access.error ? <Button size="sm" disabled={busy || access.loading}
          onClick={() => { setFailure(null); setMode(access.data?.accessMode === 'explicit' ? 'tenant-wide' : 'explicit'); }}>
          {access.data.accessMode === 'explicit' ? 'Allow tenant-wide access' : 'Require explicit assignments'}
        </Button> : null}
        <ul className="space-y-2" aria-label="Role assignments">{access.data.assignments.map(assignment => (
          <li key={`${assignment.userId}:${assignment.roleId}`} className="flex flex-wrap items-center gap-2">
            <span>{roleName(assignment.roleId)}</span> <code>{assignment.userId}</code>
            {writable ? <Button size="sm" disabled={busy} onClick={() => setRemoving(assignment)}>Remove role</Button> : null}
          </li>
        ))}</ul>
        {access.data.assignments.length === 0 ? <p>No assignments on this page.</p> : null}
        {cursor ? <Button size="sm" onClick={() => setCursor(null)}>First page</Button> : null}
        {access.data.nextCursor ? <Button size="sm" onClick={() => setCursor(access.data?.nextCursor ?? null)}>Next page</Button> : null}
      </> : null}
      {writable && usersReadable ? <div className="page-stack">
        <form onSubmit={event => { event.preventDefault(); setUserId(''); setQuery(search.trim()); }}>
          <Field label="Find an Ops user">
            <TextInput value={search} onChange={setSearch} />
          </Field>
          <Button type="submit" disabled={search.trim().length < 2 || busy}>Search users</Button>
        </form>
        {users.error ? <ResourceError error={users.error} title="Could not load users" onRetry={() => void users.refresh()} /> : null}
        <Field label="User">
          <Select value={userId} onChange={setUserId} disabled={users.loading} options={[
            { value: '', label: 'Select a user' }, ...(users.data?.users ?? []).filter(user => user.active)
              .map(user => ({ value: user.id, label: user.username })),
          ]} />
        </Field>
        <Field label="Role">
          <Select value={roleId} onChange={setRoleId} disabled={roles.loading} options={[
            { value: '', label: 'Select a role' }, ...(roles.data?.roles ?? []).map(role => ({ value: role.id, label: role.label })),
          ]} />
        </Field>
        <Button loading={busy} disabled={!userId || !roleId || !access.data} onClick={() => void save({ userId, roleId })}>Assign role</Button>
      </div> : null}
      <ConfirmDialog open={mode !== null} title={`Change access to ${server.id}?`}
        message={mode === 'tenant-wide'
          ? 'People with tenant permissions can use this server without a separate role assignment. Review those permissions before continuing.'
          : 'People without an explicit assignment on this server will lose access.'}
        tone="danger" confirmLabel="Change access" loading={busy}
        onCancel={() => { if (!busy) { setMode(null); setFailure(null); } }} onConfirm={() => void changeMode()}>
        {failure ? <p role="alert">{failure}</p> : null}
      </ConfirmDialog>
      {failure && !removing && !mode ? <p role="alert">{failure}</p> : null}
      <ConfirmDialog open={!!removing} title="Remove this server role?" message="This removes the assignment from this Agent server."
        tone="danger" confirmLabel="Remove role" loading={busy}
        onCancel={() => { if (!busy) setRemoving(null); }} onConfirm={() => { if (removing) void save(removing, true); }}>
        {failure ? <p role="alert">{failure}</p> : null}
      </ConfirmDialog>
    </Drawer>
  );
}
