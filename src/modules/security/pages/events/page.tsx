import { EmptyState, Badge, DataTable, sortBy, sortTime } from "@ui";
import {
  FusionHeader,
  NOTHING_TO_SHOW,
} from "@security/components/security-fusion/fusion-ui";
import {
  fusionFetch,
  severityTone,
  sourceLabel,
  type FusionEvent,
} from "@security/lib/security-fusion";
import { SecurityPage, useSecurityData } from "@security/lib/page-data";

export default function EventsPage(): React.ReactElement {
  const loaded = useSecurityData(() => fusionFetch<FusionEvent[]>("events?limit=100"), "events");
  return <SecurityPage data={loaded}>{(events) => (
    <div className="page-stack">
      <FusionHeader
        eyebrow="Normalized observations"
        title="Events"
        copy="Sanitized metadata only. DNS and flow records are summaries; Security Fusion captures no packets."
      />
      {!events?.length ? (
        <EmptyState {...NOTHING_TO_SHOW} message="No normalized events received." />
      ) : (
        <DataTable
          label="Security event records"
          tableClassName="min-w-[47.5rem]"
          rows={events}
          rowKey={(event) => event.id}
          columns={[
            { key: 'time', header: 'Time', className: 'num whitespace-nowrap text-xs text-text-muted', cell: (event) => new Date(event.observedAt).toLocaleString(), sort: sortBy((event) => sortTime(event.observedAt)) },
            { key: 'source', header: 'Source', cell: (event) => sourceLabel(event.source), sort: sortBy((event) => sourceLabel(event.source)) },
            { key: 'kind', header: 'Kind', cell: (event) => event.kind, sort: sortBy((event) => event.kind) },
            { key: 'summary', header: 'Summary', className: 'max-w-md text-text-muted', cell: (event) => event.summary, sort: sortBy((event) => event.summary) },
            { key: 'confidence', header: 'Confidence', cell: (event) => <Badge tone={severityTone[event.severity]}>{Math.round(event.confidence * 100)}%</Badge>, sort: sortBy((event) => event.confidence) },
          ]}
        />
      )}
    </div>
  )}</SecurityPage>;
}
