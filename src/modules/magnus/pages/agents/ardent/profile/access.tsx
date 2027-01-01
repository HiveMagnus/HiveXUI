import { Badge } from '@ui';
import type { AgentAccess } from '../schemas';

const contexts = { direct: 'Direct', peer: 'Peer', mission: 'Mission', scheduled: 'Scheduled', preview: 'Preview' };
const effects = { read: 'Read', 'external-write': 'External write', 'memory-write': 'Memory write', 'artifact-write': 'Artifact write' };
const credentials = {
  'codex-account': 'Codex account', 'model-api': 'Model API', memory: 'HiveMem', research: 'Research',
  peer: 'Peer access', telegram: 'Telegram', mattermost: 'Mattermost', 'control-read': 'Magnus read',
};
const destinations = (origins: string[] | null) => origins === null ? 'No origin limit' : origins.length ? origins.join(', ') : 'No fetch access';

export function AgentAccessReport({ access }: { access?: AgentAccess | undefined }) {
  if (!access) return <p className="m-0 text-sm text-text-muted">Access report unavailable. This runtime did not provide a valid report.</p>;
  const enforced = access.mode === 'enforced';
  return (
    <div className="grid min-w-0 gap-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={enforced ? 'success' : 'warning'}>{enforced ? 'Task policy active' : 'No task network policy'}</Badge>
        <span>{access.isolation === 'codex-read-only' ? 'Read-only Codex session · Native tools' : 'Native tools'}</span>
      </div>
      <dl className="m-0 grid min-w-0 gap-x-4 gap-y-2 sm:grid-cols-[auto_minmax(0,1fr)]">
        <dt className="text-text-muted">Credential use</dt>
        <dd className="m-0">{access.credentials.map(key => credentials[key]).join(', ') || 'None reported'}{access.memory_scope ? ' · ' + access.memory_scope + ' memory by default' : ''}</dd>
        <dt className="text-text-muted">Extensions</dt>
        <dd className="m-0 break-all">{access.extensions.join(', ') || 'None loaded'}</dd>
        <dt className="text-text-muted">Configured services</dt>
        <dd className="m-0 grid min-w-0 gap-1">
          {access.destinations.map(({ service, origin }) => (
            <span key={service} className="break-all"><span className="mr-2 capitalize">{service}</span><code className="text-xs">{origin ?? 'Unresolved'}</code></span>
          ))}
          {!access.destinations.length && 'No service origins reported'}
        </dd>
      </dl>
      <p className="m-0 text-xs text-text-muted">Each row shows the last task selection since startup. Mission grants and extension rules can narrow access further. Network rules cover task fetches, excluding native processes and downstream services.</p>
      <div className="min-w-0 divide-y divide-border border-y border-border">
        {access.contexts.map(row => (
          <details key={row.context} className="min-w-0 py-2">
            <summary className="cursor-pointer rounded-control focus-visible:outline-2 focus-visible:outline-offset-2">
              <span className="font-semibold">{contexts[row.context]}</span>
              <span className="ml-3 text-xs text-text-muted"> {row.sampled_at ? row.tools.length + ' selected · ' + row.denied.length + ' blocked' : 'No task observed'}</span>
            </summary>
            <div className="mt-2 grid min-w-0 gap-1.5 break-words text-xs">
              <div>Automatic requests · <span className="break-all">{destinations(row.services)}</span></div>
              {row.grants && !Object.keys(row.grants).length && <div>Policy allows no tools</div>}
              {Object.entries(row.grants ?? {}).filter(([name]) => !row.tools.some(tool => tool.name === name)).map(([name, allowed]) => (
                <div key={name} className="break-all">Policy allows <code>{name}</code> · {destinations(allowed)}</div>
              ))}
              {row.sampled_at && <time dateTime={row.sampled_at} className="text-text-muted">Selected {new Date(row.sampled_at).toLocaleString()}</time>}
              {row.tools.map(tool => (
                <div key={tool.name} className="grid min-w-0 gap-x-3 gap-y-1 border-t border-border pt-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                  <div className="break-all"><code>{tool.name}</code><div className="text-text-muted">{effects[tool.effect]}{tool.extension ? ' · Extension' : ''}</div></div>
                  <span className="break-all">{destinations(tool.origins)}</span>
                </div>
              ))}
              {!!row.denied.length && <div className="break-all text-warning">Blocked by policy · {row.denied.join(', ')}</div>}
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
