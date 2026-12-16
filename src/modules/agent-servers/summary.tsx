import { useServerHealth } from './health';
import { useEffect, useState } from 'react';
import { Badge, buttonClass, LoadingRows, Panel, type Tone } from '@ui';
import { RouteLink } from '../../components/route-link';
import { listAgentServers, type AgentServer } from './api';

const TONE: Record<AgentServer['status'], Tone> = { active: 'success', pending: 'warning', suspended: 'warning', revoked: 'danger', left: 'neutral' };
const AGENT_SERVERS = '/?page=agent-servers';

/** The Ops overview's first panel: the Agent servers joined to this installation, and any waiting for approval. */
export function AgentServersSummary({ onWaiting }: { onWaiting?: (count: number) => void }) {
  const [servers, setServers] = useState<AgentServer[] | null>(null);
  const health = useServerHealth(true, servers);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    listAgentServers(controller.signal).then(setServers, () => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, []);
  const pending = servers?.filter((server) => server.status === 'pending').length ?? 0;
  useEffect(() => onWaiting?.(pending), [pending, onWaiting]);
  const active = servers?.filter((server) => server.status === 'active').length ?? 0;
  return (
    <Panel
      title="Agent servers"
      eyebrow="Joined to this installation"
      actions={<RouteLink className={buttonClass({ size: 'sm' })} href={AGENT_SERVERS}>Manage Agent servers</RouteLink>}
    >
      {failed ? (
        <p role="status" className="text-sm text-text-muted">The list of Agent servers could not be read. Open Agent servers to try again.</p>
      ) : servers === null ? (
        <LoadingRows rows={2} />
      ) : servers.length === 0 ? (
        <p className="text-sm text-text-muted">No Agent server has joined yet. Agents run on Agent servers: create a join token, then run the installer on the machine that will run them.</p>
      ) : (
        <>
          <p className="text-sm text-text-muted">
            {active} active{pending ? <>, <strong className="text-warning">{pending} waiting for your approval</strong></> : null}.
          </p>
          <ul className="server-list">
            {servers.slice(0, 6).map((server) => (
              <li key={server.id}>
                <code className="font-mono text-text-strong">{server.id}</code>
                <span className="text-sm text-text-muted">{new URL(server.origin).host}</span>
                <span className="text-sm text-text-muted">{server.status === 'pending' ? 'Waiting for your approval' : `${health(server.id).version} · ${health(server.id).state} · Last seen ${health(server.id).lastSeen}`}</span>
                <Badge tone={TONE[server.status]} dot>{server.status}</Badge>
              </li>
            ))}
          </ul>
          {servers.length > 6 ? <p className="text-sm text-text-muted">And {servers.length - 6} more.</p> : null}
        </>
      )}
    </Panel>
  );
}
