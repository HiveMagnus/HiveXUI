import { useServerHealth } from './health';
import { useState } from 'react';
import { Badge, Button, ConfirmDialog, CopyField, DataTable, Drawer, Field, PageHeader, TextInput } from '@ui';
import { describeApiError } from '@lib/api-error';
import { can } from '@lib/permissions';
import type { ScreenProps } from '@lib/route-table';
import { useMagnusResource } from '../magnus/api/use-resource';
import { changeAgentServer, createJoinToken, listAgentServers, type AgentServer, type JoinToken, type LinkAction } from './api';
import { AgentServerAccess } from './access';

const actions: Record<AgentServer['status'], LinkAction[]> = {
  pending: ['approve', 'revoke'], active: ['suspend', 'revoke'], suspended: ['resume', 'revoke'], left: [], revoked: [],
};
const titles: Record<LinkAction, string> = { approve: 'Approve', suspend: 'Suspend', resume: 'Resume', revoke: 'Revoke' };
const productLinks: Record<string, { label: string; view: string }> = {
  emberpath: { label: 'Emberpath', view: 'routers' },
  hivemem: { label: 'HiveMem', view: 'memories' },
  hiveskills: { label: 'HiveSkills', view: 'skills' },
  chattermost: { label: 'ChatterMost', view: 'chat' },
};

const GUIDE = 'https://github.com/HiveMagnus/Hive/blob/main/deployment/AGENT_SERVERS.md';
/** The same release as this Ops server, when the Registry names a published one. */
export const installCommand = (release: string | null): string =>
  './hive.sh install --kind agents' + (release && /^\d+\.\d+\.\d+$/.test(release) ? ` --release ${release}` : '');
/** Prints the link with its key fingerprint. `id` is validated by the directory's schema. */
export const linkStatusCommand = (id: string): string => `./hive.sh link status --config ~/.config/hive/${id}/installation.json`;

export function AgentServersPage({ currentUser }: ScreenProps) {
  const readable = can(currentUser, 'iam:clients:read');
  const writable = can(currentUser, 'iam:clients:write') && can(currentUser, 'iam:roles:write');
  const rolesReadable = can(currentUser, 'iam:roles:read');
  const links = useMagnusResource(listAgentServers, [], { enabled: readable });
  const health = useServerHealth(readable, links.data);
  const [selection, setSelection] = useState<{ server: AgentServer; action: LinkAction } | null>(null);
  const [accessServer, setAccessServer] = useState<AgentServer | null>(null);
  const [fingerprint, setFingerprint] = useState('');
  const [join, setJoin] = useState<JoinToken | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  function select(server: AgentServer, action: LinkAction) {
    setSelection({ server, action });
    setFingerprint('');
    setFailure(null);
  }

  async function mint() {
    if (!writable || busy) return;
    setFailure(null);
    setCopied(false);
    setBusy(true);
    try {
      setJoin(await createJoinToken());
    } catch (error) {
      setFailure(describeApiError(error, 'Could not create a join token'));
    } finally {
      setBusy(false);
    }
  }

  async function change() {
    if (!selection || !writable || busy
      || (selection.action === 'approve' && fingerprint.trim().toLowerCase() !== selection.server.keyFingerprint)) return;
    setFailure(null);
    setBusy(true);
    try {
      await changeAgentServer(selection.server, selection.action, fingerprint.trim().toLowerCase());
      setSelection(null);
      await links.refresh();
    } catch (error) {
      setFailure(describeApiError(error, 'Could not update the Agent server'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader title="Agent servers" actions={writable ? <Button variant="primary" loading={busy && !selection} onClick={() => void mint()}>Create join token</Button> : undefined} />
      {readable && links.data?.some(server => server.status === 'active' && health(server.id).missing) ? (
        <p role="status">
          An approved Agent server is missing from the Ops Registry. Ask the Ops operator to run{' '}
          <code>hive.sh agent-servers reconcile</code> with the Ops configuration and a protected operator token.
          Refresh this page after the next Agent sync.
        </p>
      ) : null}
      {!readable ? <p role="status">Your Ops account needs permission to read Agent server links.</p> : (
        <DataTable label="Agent servers" rows={links.data} rowKey={server => server.id} loading={links.loading}
          error={links.error} errorTitle="Could not load Agent servers" onRetry={() => void links.refresh()}
          empty="No Agent servers are linked" columns={[
            { key: 'id', header: 'Server', cell: server => server.id, sort: (a, b) => a.id.localeCompare(b.id) },
            { key: 'origin', header: 'Origin', cell: server => server.status === 'active'
              ? <a href={server.origin} target="_blank" rel="noreferrer">{server.origin}</a> : server.origin },
            { key: 'status', header: 'Status', sort: (a, b) => a.status.localeCompare(b.status), cell: server => <Badge tone={server.status === 'active' ? 'success' : server.status === 'pending' ? 'warning' : 'neutral'}>{server.status}</Badge> },
            { key: 'release', header: 'Release', cell: server => server.status === 'pending' ? '—' : health(server.id).version },
            { key: 'seen', header: 'Last seen', cell: server => server.status === 'pending' ? '—' : health(server.id).lastSeen },
            { key: 'health', header: 'Sync health', cell: server => server.status === 'pending' ? 'Waiting for approval' : <span title="Not seen recently means no Registry update in 24 hours.">{health(server.id).state}</span> },
            { key: 'products', header: 'Products', cell: server => <div className="flex flex-wrap gap-2">
              {server.products.map(product => {
                const link = Object.hasOwn(productLinks, product) ? productLinks[product] : undefined;
                return server.status === 'active' && link
                  ? <a key={product} href={new URL('/?page=' + link.view, server.origin).href} target="_blank" rel="noreferrer">{link.label}</a>
                  : <span key={product}>{link?.label ?? product}</span>;
              })}
            </div> },
            { key: 'actions', header: 'Actions', cell: server => <div className="flex flex-wrap gap-2">
              {rolesReadable && actions[server.status].length > 0 ?
                <Button size="sm" onClick={() => setAccessServer(server)}>Access</Button> : null}
              {writable ? actions[server.status].map(action => <Button key={action}
                variant="default" size="sm" disabled={busy} onClick={() => select(server, action)}>{titles[action]}</Button>) : null}
            </div> },
          ]} />
      )}
      {failure && !selection ? <p role="alert" className="m-0 text-sm text-danger">{failure}</p> : null}
      {accessServer ? <AgentServerAccess server={accessServer} writable={writable}
        usersReadable={can(currentUser, 'iam:users:read')} close={() => setAccessServer(null)} /> : null}
      <Drawer open={join !== null} title="Agent server join token" onClose={() => setJoin(null)}
        footer={<Button onClick={() => setJoin(null)}>Done</Button>}>
        {join ? <>
          <Field label="One-time join token" hint={`Expires ${new Date(join.expiresAt).toLocaleString()}`}>
            <TextInput value={join.token} onChange={() => {}} readOnly />
          </Field>
          <Button onClick={() => {
            void navigator.clipboard?.writeText(join.token).then(() => setCopied(true), () => setCopied(false));
          }}>{copied ? 'Copied' : 'Copy join token'}</Button>
          <h3>What to do next</h3>
          <ol className="grid list-decimal gap-3 pl-5">
            <li>On the Linux machine that will run your agents, download Hive:
              <CopyField value="git clone https://github.com/HiveMagnus/Hive.git hive && cd hive" label="Copy download command" /></li>
            <li>Start the installer:
              <CopyField value={installCommand(health.release)} label="Copy install command" />
              Paste the token when it asks for the <strong>One-time Ops join token</strong>. Never put the token in a command.</li>
            <li>When the installer shows a fingerprint, come back to this page and choose <strong>Approve</strong>.</li>
          </ol>
          <p className="text-sm text-text-muted">You need the public CA certificate of this Ops server and an HTTPS name for the new machine. <a href={GUIDE} target="_blank" rel="noreferrer">Read the Agent server guide</a></p>
        </> : null}
      </Drawer>
      <Drawer open={selection?.action === 'approve'} title={`Approve ${selection?.server.id ?? ''}`}
        onClose={() => { if (!busy) setSelection(null); }}
        footer={<Button variant="primary" loading={busy} onClick={() => void change()}
          disabled={fingerprint.trim().toLowerCase() !== selection?.server.keyFingerprint}>Approve link</Button>}>
        <p>The fingerprint proves that this request came from your machine. Enter the one shown on the Agent server itself.</p>
        <p>The installer prints it and waits. If that terminal is gone, run this in the Hive folder on the Agent server and read <code>keyFingerprint</code>:</p>
        {selection ? <CopyField value={linkStatusCommand(selection.server.id)} label="Copy fingerprint command" /> : null}
        <p className="text-sm text-text-muted">The path uses the installation name <code>{selection?.server.id}</code>. Change it if you saved the configuration somewhere else.</p>
        <Field label="Key fingerprint">
          <TextInput value={fingerprint} onChange={setFingerprint} placeholder="0000:0000:0000:0000" autoComplete="off" spellCheck={false} />
        </Field>
        {fingerprint.trim() && selection?.action === 'approve' ? <p role="status">
          {fingerprint.trim().toLowerCase() === selection.server.keyFingerprint
            ? 'The fingerprint matches.' : 'The fingerprint does not match. Check the Agent server terminal.'}
        </p> : null}
        {failure ? <p role="alert" className="m-0 text-sm text-danger">{failure}</p> : null}
      </Drawer>
      <ConfirmDialog open={selection !== null && selection.action !== 'approve'}
        title={selection ? `${titles[selection.action]} ${selection.server.id}?` : ''}
        message={selection?.action === 'revoke' ? 'Revoking this link is permanent. The Agent server must join under a new ID.' :
          selection?.action === 'suspend' ? 'The Agent server will stop receiving new Ops tokens.' : 'The Agent server can receive Ops tokens again.'}
        tone={selection?.action === 'resume' ? 'warning' : 'danger'} loading={busy}
        confirmLabel={selection ? titles[selection.action] : 'Confirm'}
        onCancel={() => { if (!busy) setSelection(null); }} onConfirm={() => void change()}>
        {failure ? <p role="alert" className="m-0 text-sm text-danger">{failure}</p> : null}
      </ConfirmDialog>
    </div>
  );
}
