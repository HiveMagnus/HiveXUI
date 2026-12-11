import { ExternalLink } from 'lucide-react';
import { Panel } from '@ui';
import { RouteLink } from '../../components/route-link';
import { opsOrigin, productInstalled } from '../../lib/runtime';
import type { Product } from '../../lib/transport';

const PLACES: readonly { product: Product; href: string; label: string; about: string }[] = [
  { product: 'emberpath', href: '/?page=routers', label: 'Model routing', about: 'Providers, routes and traces of every model call' },
  { product: 'hivemem', href: '/?page=memories', label: 'Memories', about: 'What agents on this server remember' },
  { product: 'hiveskills', href: '/?page=skills', label: 'Skills', about: 'Signed skills agents here can use' },
  { product: 'chattermost', href: '/?page=chat', label: 'Chat', about: 'Channels where people and agents talk' },
];

/** The Agents overview's first panel: what runs on this server, and the way to the Ops server for everything else. */
export function OnThisServer() {
  const places = PLACES.filter((place) => productInstalled(place.product));
  const ops = opsOrigin();
  return (
    <Panel title="On this server">
      {places.length ? (
        <ul className="place-list">
          {places.map((place) => (
            <li key={place.product}>
              <RouteLink href={place.href}>{place.label}</RouteLink>
              <span className="text-sm text-text-muted">{place.about}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="text-sm text-text-muted">
        Hosts, agent profiles, Studio projects and sign-in accounts are managed on the Ops server.{' '}
        {ops ? <a href={ops} target="_blank" rel="noreferrer">Open Ops <ExternalLink className="inline size-3" aria-hidden="true" /></a> : null}
      </p>
    </Panel>
  );
}
