import { useState } from 'react';
import { useStore } from '../lib/store';
import type { AuditEvent } from '../lib/types';
import { formatTime, relativeTime } from '../lib/format';
import { Badge, Button, Drawer, EmptyState, JsonBlock, Panel, PageHeader, DataTable, sortBy, sortTime } from '../components/ui';
import { Icon } from '../components/icons';

export function AuditPage() {
  const { data, refresh, refreshing } = useStore();
  const [selected, setSelected] = useState<AuditEvent | null>(null);

  return (
    <>
      <PageHeader
        title="Routing audit"
        description="Every change an administrator made, with who made it and when."
        actions={<Button variant="ghost" icon={<Icon.Refresh className="btn-ico" />} loading={refreshing} onClick={() => void refresh()}>
          Refresh
        </Button>}
      />

      <Panel title="Events" eyebrow={`${data.audit.length} records`}>
        {data.audit.length === 0 ? (
          <EmptyState icon={<Icon.Scroll width={34} height={34} />} message="No audit events recorded." />
        ) : (
          <DataTable<AuditEvent>
            label="Model audit events"
            rows={data.audit}
            rowKey={(event) => event.id}
            onRowClick={setSelected}
            rowFocus={false}
            columns={[
              {
                key: 'when',
                header: 'When',
                className: 'cell-mono',
                // The row is the mouse target. This is the same action for the keyboard.
                cell: (event) => (
                  <button type="button" className="row-open" title={formatTime(event.createdAt)} onClick={() => setSelected(event)}>
                    {relativeTime(event.createdAt)}
                    <span className="sr-only">: open audit event {event.action}</span>
                  </button>
                ),
                sort: sortBy((event) => sortTime(event.createdAt)),
              },
              { key: 'action', header: 'Action', className: 'cell-strong', cell: (event) => event.action, sort: sortBy((event) => event.action) },
              {
                key: 'entity',
                header: 'Entity',
                className: 'cell-mono',
                cell: (event) => (
                  <>
                    {event.entityType ?? '—'}
                    {event.entityId ? <span className="cell-mono"> · {event.entityId.slice(0, 8)}</span> : null}
                  </>
                ),
                sort: sortBy((event) => event.entityType),
              },
              { key: 'actor', header: 'Actor', className: 'cell-mono', cell: (event) => event.adminUser?.username ?? '—', sort: sortBy((event) => event.adminUser?.username) },
              { key: 'type', header: 'Type', cell: (event) => <Badge tone={event.actorType === 'admin' ? 'accent' : 'neutral'}>{event.actorType}</Badge>, sort: sortBy((event) => event.actorType) },
            ]}
          />
        )}
      </Panel>

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        eyebrow="Audit event"
        title={selected?.action ?? ''}
        footer={
          <Button variant="ghost" onClick={() => setSelected(null)}>
            Close
          </Button>
        }
      >
        {selected ? (
          <>
            <div className="kv-list">
              <div className="kv-row">
                <span>Actor</span>
                <span className="cell-mono">{selected.adminUser?.username ?? selected.actorType}</span>
              </div>
              <div className="kv-row">
                <span>Entity</span>
                <span className="cell-mono">{selected.entityType ?? '—'}</span>
              </div>
              <div className="kv-row">
                <span>Entity ID</span>
                <span className="cell-mono">{selected.entityId ?? '—'}</span>
              </div>
              <div className="kv-row">
                <span>When</span>
                <span className="cell-mono">{formatTime(selected.createdAt)}</span>
              </div>
            </div>
            {selected.metadataJson ? (
              <>
                <p className="panel-eyebrow mt-5">
                  Metadata
                </p>
                <JsonBlock value={selected.metadataJson} />
              </>
            ) : null}
          </>
        ) : null}
      </Drawer>
    </>
  );
}
