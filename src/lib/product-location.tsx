import { useEffect, useState } from 'react';
import { BRAND } from '@edition/brand';
import { opsOrigin } from './runtime';
import type { Product } from './transport';
import { listAgentServers, type AgentServer } from '../modules/agent-servers/api';

// Only fixed page names travel to a different origin. In particular, do not
// forward an Ops query string, actor ID, trace ID or credential to a workspace.
export const agentPages = {
  emberpath: 'routers', hivemem: 'memories', hiveskills: 'skills', chattermost: 'chat',
} as const;

export function remoteProduct(product: Product) {
  return (BRAND.edition === 'ops' && Object.hasOwn(agentPages, product)) ||
    (BRAND.edition === 'agents' && ['magnus', 'cindertrace', 'ardentstudio', 'oathweave'].includes(product));
}

export function ProductLocation({ product, view }: { product: Product; view?: 'traces' | 'keys' }) {
  if (!remoteProduct(product)) return null;
  if (BRAND.edition === 'agents') {
    const origin = opsOrigin();
    return <span>{product === 'magnus' ? 'Agent identity comes from Ops.' : 'Managed on Ops.'}{' '}
      {origin ? <a href={origin} target="_blank" rel="noreferrer">Open Ops</a> : null}</span>;
  }
  const page = product === 'emberpath' && view ? view : agentPages[product as keyof typeof agentPages];
  return <DirectoryLinks product={product} page={page} />;
}

// Coalesce simultaneous requests from panels. Never retain a directory after
// the last consumer leaves the screen.
let pending: { controller: AbortController; result: Promise<AgentServer[]>; users: number } | null = null;
function readDirectory() {
  if (!pending) {
    const controller = new AbortController();
    pending = { controller, result: listAgentServers(controller.signal), users: 0 };
  }
  pending.users++;
  return pending;
}

function DirectoryLinks({ product, page }: { product: Product; page: string }) {
  const [servers, setServers] = useState<AgentServer[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    const request = readDirectory();
    void request.result.then(data => { if (live) setServers(data); }, () => { if (live) setFailed(true); });
    return () => {
      live = false;
      if (--request.users === 0) {
        request.controller.abort();
        pending = null;
      }
    };
  }, []);
  if (failed) return <span>Agent server directory unavailable.</span>;
  if (!servers) return <span role="status">Checking Agent servers…</span>;
  const active = servers.filter(server => server.status === 'active' && server.products.includes(product));
  if (!active.length) return <span>No active Agent server lists this product.</span>;
  return <span className="inline-flex flex-wrap gap-x-3 gap-y-1">{active.slice(0, 3).map(server =>
    <a key={server.id} href={new URL('/?page=' + page, server.origin).href} target="_blank" rel="noreferrer">
      On Agent server {server.id}
    </a>)}
    {active.length > 3 ? <a href="/?page=agent-servers">All Agent servers</a> : null}
  </span>;
}
