import { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import type { Trace } from '../lib/types';
import { formatTime, relativeTime } from '../lib/format';
import { Badge, Button, Drawer, EmptyState, JsonBlock, OutcomeBadge, Panel, PageHeader, DataTable, sortBy, sortTime } from '../components/ui';
import { Icon } from '../components/icons';

export function TracesPage() {
  const { data, refresh, refreshing } = useStore();
  const [selected, setSelected] = useState<Trace | null>(null);

  useEffect(() => { const id = new URLSearchParams(location.search).get('trace'); if (id) setSelected(data.traces.find((trace) => trace.id === id) ?? null); }, [data.traces]);
  function selectTrace(trace: Trace | null) { setSelected(trace); const url = new URL(location.href); if (trace) url.searchParams.set('trace', trace.id); else url.searchParams.delete('trace'); history.replaceState(null, '', url); }
  return (
    <>
      <PageHeader
        title="Traces"
        description="Every model request: which provider answered, how it went and how long it took."
        actions={<Button variant="ghost" icon={<Icon.Refresh className="btn-ico" />} loading={refreshing} onClick={() => void refresh()}>
          Refresh
        </Button>}
      />

      <Panel title="Recent Requests" eyebrow={`${data.traces.length} traces`}>
        {data.traces.length === 0 ? (
          <EmptyState icon={<Icon.Activity width={34} height={34} />} message="No traces recorded yet." />
        ) : (
          <DataTable<Trace>
            label="Recent requests"
            rows={data.traces}
            rowKey={(trace) => trace.id}
            onRowClick={selectTrace}
            rowFocus={false}
            columns={[
              {
                key: 'when',
                header: 'When',
                className: 'cell-mono',
                // The row is the mouse target. This is the same action for the keyboard.
                cell: (trace) => (
                  <button type="button" className="row-open" title={formatTime(trace.createdAt)} onClick={() => selectTrace(trace)}>
                    {relativeTime(trace.createdAt)}
                    <span className="sr-only">: open trace {trace.method} {trace.path}</span>
                  </button>
                ),
                sort: sortBy((trace) => sortTime(trace.createdAt)),
              },
              {
                key: 'route',
                header: 'Route',
                cell: (trace) => (
                  <>
                    <span className="cell-strong">{trace.routeKey ?? trace.path}</span>
                    <div className="cell-mono">
                      {trace.method} {trace.path}
                    </div>
                  </>
                ),
                sort: sortBy((trace) => trace.routeKey ?? trace.path),
              },
              { key: 'provider', header: 'Provider', cell: (trace) => (trace.provider?.name ? <Badge tone="info">{trace.provider.name}</Badge> : <Badge tone="neutral">—</Badge>), sort: sortBy((trace) => trace.provider?.name) },
              { key: 'model', header: 'Model', className: 'cell-mono', cell: (trace) => trace.providerModel ?? '—', sort: sortBy((trace) => trace.providerModel) },
              { key: 'outcome', header: 'Outcome', cell: (trace) => <OutcomeBadge outcome={trace.outcome} />, sort: sortBy((trace) => trace.outcome) },
              { key: 'status', header: 'Status', className: 'cell-mono', cell: (trace) => trace.statusCode ?? '—', sort: sortBy((trace) => trace.statusCode) },
            ]}
          />
        )}
      </Panel>

      <Drawer
        open={Boolean(selected)}
        onClose={() => selectTrace(null)}
        eyebrow="Trace detail"
        title={selected ? `${selected.method} ${selected.path}` : ''}
        footer={
          <Button variant="ghost" onClick={() => selectTrace(null)}>
            Close
          </Button>
        }
      >
        {selected ? (
          <>
            <div className="kv-list">
              <div className="kv-row">
                <span>Outcome</span>
                <OutcomeBadge outcome={selected.outcome} />
              </div>
              <div className="kv-row">
                <span>Status</span>
                <span className="cell-mono">{selected.statusCode ?? '—'}</span>
              </div>
              <div className="kv-row">
                <span>Provider</span>
                <span className="cell-mono">{selected.provider?.name ?? selected.providerKind ?? '—'}</span>
              </div>
              <div className="kv-row">
                <span>Model</span>
                <span className="cell-mono">{selected.providerModel ?? '—'}</span>
              </div>
              <div className="kv-row">
                <span>Route key</span>
                <span className="cell-mono">{selected.routeKey ?? '—'}</span>
              </div>
              <div className="kv-row">
                <span>Time</span>
                <span className="cell-mono">{formatTime(selected.createdAt)}</span>
              </div>
            </div>

            {selected.events && selected.events.length > 0 ? (
              <>
                <p className="panel-eyebrow mt-5">
                  Event timeline
                </p>
                <JsonBlock value={selected.events} />
              </>
            ) : null}

            <p className="panel-eyebrow mt-5">
              Raw trace
            </p>
            <JsonBlock value={selected} />
          </>
        ) : null}
      </Drawer>
    </>
  );
}
