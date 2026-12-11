import { adminApi } from '../../lib/api';
import { Button, Panel, DataTable, sortBy, sortTime } from '../../components/ui';
import { formatTime } from '../../lib/format';
import type { IamSession } from '../../lib/types';
import type { IamOps } from './use-iam-operations';

export function SessionsSection({ ops }: { ops: IamOps }) {
  const {
    confirmAction,
    sessions,
    canRevokeSessions,
    run,
  } = ops;
  return (
    <Panel title="Sessions" eyebrow="Active access">
      <p>Review each session before revoking it. A shared IP address or browser
        does not mean two sessions are duplicates.</p>
      <DataTable<IamSession>
        label="Sessions"
        rows={sessions}
        rowKey={(session) => session.id}
        empty="No active sessions."
        columns={[
          {
            key: 'user',
            header: 'User',
            cell: (session) => (
              <>
                <strong>{session.user?.email ?? session.userId}</strong>
                <span className="row-sub">
                  {session.userAgent ?? 'No user agent'}
                </span>
              </>
            ),
            sort: sortBy((session) => session.user?.email ?? session.userId),
          },
          { key: 'ip', header: 'IP', className: 'cell-mono', cell: (session) => session.ipAddress ?? '-', sort: sortBy((session) => session.ipAddress) },
          { key: 'created', header: 'Created', cell: (session) => formatTime(session.createdAt), sort: sortBy((session) => sortTime(session.createdAt)) },
          { key: 'expires', header: 'Expires', cell: (session) => formatTime(session.expiresAt), sort: sortBy((session) => sortTime(session.expiresAt)) },
          {
            key: 'actions',
            header: 'Actions',
            cell: (session) => (
              <>
                <Button
                  size="sm"
                  variant="danger"
                  disabled={!canRevokeSessions}
                  onClick={async () => {
                    if (
                      await confirmAction({ title: 'Revoke session', message: 'Revoke this session?', confirmLabel: 'Revoke' })
                    )
                      void run(
                        () => adminApi.revokeIamSession(session.id),
                        'Session revoked',
                      );
                  }}
                >
                  Revoke
                </Button>
              </>
            ),
          },
        ]}
      />
    </Panel>
  );
}
