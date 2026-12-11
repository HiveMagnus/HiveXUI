import { BRAND } from '@edition/brand';
import type { ViewKey } from '../lib/navigation';
import { useRegistry } from '../lib/registry';
import { opsOrigin } from '../lib/runtime';
import { ExternalLink } from 'lucide-react';
import { Icon } from './icons';

/**
 * Which server of the installation this UI is: "Ops server" or "Agent server", the installation's
 * name once the Hive Registry has answered, and the way to the other kind. The suite edition is the
 * whole installation and shows nothing.
 */
export function ServerChip({ canOpen, onNavigate }: { canOpen: (view: ViewKey) => boolean; onNavigate: (view: ViewKey) => void }) {
  const registry = useRegistry();
  const server = BRAND.server;
  if (!server) return null;
  const { link } = server;
  const ops = opsOrigin();
  return (
    <div className="server-chip">
      <Icon.Server aria-hidden="true" />
      <span className="server-chip__kind">{server.label}</span>
      {registry.status === 'ready' ? <code className="server-chip__name">{registry.installationId}</code> : null}
      {'view' in link ? (
        canOpen(link.view as ViewKey) ? <button type="button" className="server-chip__link" onClick={() => onNavigate(link.view as ViewKey)}>{link.label}</button> : null
      ) : ops ? (
        <a className="server-chip__link" href={ops} target="_blank" rel="noreferrer">{link.label}<ExternalLink aria-hidden="true" /></a>
      ) : null}
    </div>
  );
}
