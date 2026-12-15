// What the overview says is waiting on this person: products that are not ready, Agent servers to
// approve, and unread inbox events that are more than information.
import { Fragment } from 'react';
import { TriangleAlert } from 'lucide-react';
import { StatCard } from '@ui';
import { RouteLink } from '../../components/route-link';
import { isUnread } from '../inbox/feeds';
import { inboxFor, useInbox, type InboxSnapshot } from '../inbox/store';

export interface Waiting {
  products: number;
  approvals: number;
  alerts: number;
}
export const waitingTotal = ({ products, approvals, alerts }: Waiting): number => products + approvals + alerts;
export const urgentUnread = (inbox: Pick<InboxSnapshot, 'events' | 'read'>): number =>
  inbox.events.filter((event) => event.severity !== 'info' && isUnread(event, inbox.read)).length;

const count = (value: number, one: string, many: string) => `${value} ${value === 1 ? one : many}`;

export function AttentionCard({ waiting }: { waiting: Waiting }) {
  const total = waitingTotal(waiting);
  const parts = [
    waiting.products ? <span>{count(waiting.products, 'product', 'products')} not ready</span> : null,
    waiting.approvals ? <RouteLink href="/?page=agent-servers">{count(waiting.approvals, 'Agent server', 'Agent servers')} to approve</RouteLink> : null,
    waiting.alerts ? <RouteLink href="/?page=inbox">{count(waiting.alerts, 'unread alert', 'unread alerts')}</RouteLink> : null,
  ].filter((part) => part !== null);
  return (
    <StatCard
      label="Need attention"
      tone={waiting.products ? 'danger' : total ? 'warning' : 'neutral'}
      icon={<TriangleAlert />}
      value={total}
      sub={parts.length ? parts.map((part, index) => <Fragment key={index}>{index ? ' · ' : null}{part}</Fragment>) : 'nothing is waiting on you'}
    />
  );
}

function WithInbox({ subject, waiting }: { subject: string; waiting: Omit<Waiting, 'alerts'> }) {
  const inbox = useInbox(inboxFor(subject));
  return <AttentionCard waiting={{ ...waiting, alerts: urgentUnread(inbox) }} />;
}

/** The figure, with the signed-in person's inbox when there is one. */
export function Attention({ subject, ...waiting }: { subject: string | undefined } & Omit<Waiting, 'alerts'>) {
  return subject ? <WithInbox subject={subject} waiting={waiting} /> : <AttentionCard waiting={{ ...waiting, alerts: 0 }} />;
}
