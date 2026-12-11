import { Badge, Pagination, Panel, StatCard, DataTable } from '../../components/ui';
import { formatTime } from '../../lib/format';
import { safeDetail, shownRange } from './shared';
import type { IamAuditEvent } from '../../lib/types';
import { AUDIT_PAGE_SIZE, type IamOps } from './use-iam-operations';

export function AuditSection({ ops }: { ops: IamOps }) {
  const {
    auditStats,
    auditEvents,
    auditTotal,
    auditPage,
    showAuditPage,
    pageLoading,
  } = ops;
  return (
    <>
      <div className="stats-grid">
        <StatCard
          label="Total Events"
          value={auditStats?.totalEvents ?? 0}
          sub="last 30 days"
          tone="accent"
        />
        <StatCard
          label="Successful"
          value={auditStats?.successCount ?? 0}
          sub="authorized actions"
          tone="accent"
        />
        <StatCard
          label="Failures"
          value={auditStats?.failureCount ?? 0}
          sub="failed auth"
          tone="danger"
        />
        <StatCard
          label="Denied"
          value={auditStats?.deniedCount ?? 0}
          sub="policy blocks"
          tone="accent"
        />
      </div>
      <Panel title="Audit events" eyebrow={shownRange(auditPage, AUDIT_PAGE_SIZE, auditEvents.length, auditTotal, 'events')}>
        <DataTable<IamAuditEvent>
          label="Identity audit events"
          rows={auditEvents}
          rowKey={(event) => event.id}
          empty="No audit events found."
          columns={[
            { key: 'time', header: 'Time', className: 'cell-mono', cell: (event) => formatTime(event.timestamp) },
            {
              key: 'event',
              header: 'Event',
              cell: (event) => (
                <>
                  <strong>{event.eventType}</strong>
                  <span className="row-sub">
                    {event.category} / {event.action}
                  </span>
                </>
              ),
            },
            { key: 'actor', header: 'Actor', cell: (event) => event.actorEmail ?? event.actorId ?? event.actorType },
            {
              key: 'outcome',
              header: 'Outcome',
              cell: (event) => (
                <>
                  <Badge
                    tone={
                      event.outcome === 'SUCCESS'
                        ? 'success'
                        : event.outcome === 'DENIED'
                          ? 'warning'
                          : 'danger'
                    }
                  >
                    {event.outcome}
                  </Badge>
                </>
              ),
            },
            { key: 'detail', header: 'Detail', className: 'cell-mono cell-long', cell: (event) => safeDetail(event.detail) },
          ]}
        />
        {auditTotal > AUDIT_PAGE_SIZE || auditPage > 1 ? (
          <Pagination
            label="Audit pages"
            summary={shownRange(auditPage, AUDIT_PAGE_SIZE, auditEvents.length, auditTotal, 'events')}
            hasPrevious={auditPage > 1}
            hasNext={auditPage * AUDIT_PAGE_SIZE < auditTotal}
            loading={pageLoading}
            onPrevious={() => showAuditPage(auditPage - 1)}
            onNext={() => showAuditPage(auditPage + 1)}
          />
        ) : null}
      </Panel>
    </>
  );
}
