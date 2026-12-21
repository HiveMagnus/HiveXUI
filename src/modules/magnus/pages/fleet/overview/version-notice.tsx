import { useState } from 'react';
import { ArrowUpCircle, X } from 'lucide-react';
import { z } from 'zod';
import { IconButton, Panel, buttonClass } from '@ui';
import { magnus } from '../../../api/client';
import { useMagnusResource } from '../../../api/use-resource';
import { crossesMajor } from '../nodes/agent-upgrade-view';
import Link from '../../../navigation';

// GET /system/updates is a browser read. Do not render CLI commands or external links from registry metadata.
const agent = z.object({ nodeId: z.string(), name: z.string(), version: z.string() });
export const versionReport = z.object({
  success: z.literal(true),
  data: z.object({
    server: z.object({
      current: z.string(), latest: z.string().nullable(), latestMajor: z.string().nullable(),
      updateAvailable: z.boolean(), breaking: z.boolean(),
      releases: z.array(z.object({ version: z.string(), summary: z.string() })),
      newRequiredEnv: z.array(z.object({ name: z.string(), component: z.string() })),
      attention: z.array(z.object({ name: z.string(), impact: z.string() })),
    }),
    agents: z.object({
      expected: z.string(), behind: z.array(agent), ahead: z.array(agent), unknown: z.array(agent),
      upgradesEnabled: z.boolean(),
    }),
  }),
});

export function VersionNotice() {
  const { data, error } = useMagnusResource(signal => magnus.get('/system/updates', versionReport, { signal }), [], { pollMs: 30 * 60_000 });
  const [dismissed, setDismissed] = useState('');
  if (!data) return null;
  const { server, agents } = data.data;
  const newer = server.updateAvailable && server.latest;
  const groups = [
    ['behind', agents.behind], ['ahead', agents.ahead], ['unknown', agents.unknown],
  ] as const;
  const mismatches = groups.filter(([, nodes]) => nodes.length);
  const majorChanges = agents.behind.filter(node => crossesMajor(node.version, agents.expected)).length;
  const key = JSON.stringify(data.data);
  if ((!newer && !server.latestMajor && !mismatches.length) || dismissed === key) return null;

  return (
    <Panel tone="warning" title={<span className="flex items-center gap-2"><ArrowUpCircle className="size-4" />Magnus versions</span>}
      actions={<IconButton label="Dismiss version notice" onClick={() => setDismissed(key)} icon={<X className="size-4" />} />}>
      <div className="grid gap-2 text-sm [overflow-wrap:anywhere]">
        {error ? <span role="status">Refresh failed. Showing the last version report.</span> : null}
        {newer ? <>
          <strong>Magnus {newer} available · running {server.current}{server.breaking ? ' · breaking changes' : ''}</strong>
          {server.releases.filter(release => release.summary).map(release => <span key={release.version}>{release.version} · {release.summary}</span>)}
          {server.newRequiredEnv.length ? <span>Required settings: {server.newRequiredEnv.map(v => `${v.name} (${v.component})`).join(', ')}</span> : null}
          {server.attention.length ? <span>Plan a maintenance window for {server.attention.map(m => `${m.name} (${m.impact})`).join(', ')}.</span> : null}
        </> : null}
        {server.latestMajor ? <span>Major release {server.latestMajor} requires a separate upgrade review.</span> : null}
        {newer || server.latestMajor ? <span>For Hive installations, use the signed suite upgrade. <a href="https://github.com/HiveMagnus/Magnus/blob/main/UPGRADING.md" target="_blank" rel="noreferrer" className="text-accent underline">Upgrade guide</a></span> : null}
        {mismatches.length ? <>
          <details>
            <summary className="cursor-pointer">Expected agent {agents.expected} · {mismatches.map(([label, nodes]) => `${nodes.length} ${label}`).join(' · ')}</summary>
            <ul>{mismatches.flatMap(([label, nodes]) => nodes.map(node => (
              <li key={node.nodeId}><Link href={`/nodes/${encodeURIComponent(node.nodeId)}`} className="text-accent underline">{node.name}</Link> · {node.version || 'unreported'} ({label})</li>
            )))}</ul>
          </details>
          {majorChanges > 0 ? <span>Major version changes need separate approval on {majorChanges} node(s).</span> : null}
          {agents.behind.length && agents.upgradesEnabled ?
            <Link href="/nodes?upgrade=agents" className={buttonClass({ size: 'sm', className: 'justify-self-start' })}>Review agent upgrades</Link> :
            <Link href="/nodes" className="justify-self-start text-accent underline">Review nodes</Link>}
        </> : null}
      </div>
    </Panel>
  );
}
