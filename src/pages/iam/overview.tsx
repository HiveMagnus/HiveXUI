import { can } from '../../lib/permissions';
import { Badge, Panel, StatCard, DataTable, sortBy, sortTime } from '../../components/ui';
import { relativeTime } from '../../lib/format';
import type { IamSession } from '../../lib/types';
import type { IamOps } from './use-iam-operations';

export function OverviewSection({ ops }: { ops: IamOps }) {
  const {
    currentUser,
    users,
    usersTotal,
    userQuery,
    serviceAccounts,
    clients,
    sessions,
    auditStats,
    health,
    canRevokeSessions,
    activeUsers,
    activeTechnical,
    activeBots,
    activeSessions,
  } = ops;
  const status = String(health?.status ?? 'unknown');
  return (
    <>
      <div className="stats-grid">
        <StatCard
          label="Login Users"
          value={
            can(currentUser, 'iam:users:read') ? (userQuery.search ? users.length : Math.max(usersTotal, users.length)) : 'Unavailable'
          }
          sub={
            can(currentUser, 'iam:users:read')
              ? usersTotal > users.length && !userQuery.search
                ? `${activeUsers} active of the first ${users.length}`
                : `${activeUsers} active`
              : 'Permission required'
          }
          tone="accent"
        />
        <StatCard
          label="Service Accounts"
          value={
            can(currentUser, 'iam:sa:read')
              ? serviceAccounts.length
              : 'Unavailable'
          }
          sub={
            can(currentUser, 'iam:sa:read')
              ? `${activeTechnical} active`
              : 'Permission required'
          }
          tone="accent"
        />
        <StatCard
          label="Clients"
          value={
            can(currentUser, 'iam:clients:read')
              ? clients.length
              : 'Unavailable'
          }
          sub={
            can(currentUser, 'iam:clients:read')
              ? `${activeBots} active`
              : 'Permission required'
          }
          tone="accent"
        />
        <StatCard
          label="Active Sessions"
          value={canRevokeSessions ? activeSessions : 'Unavailable'}
          sub={
            auditStats
              ? `${auditStats.totalEvents} audit events / 30d`
              : 'Audit summary unavailable'
          }
          tone="accent"
        />
      </div>
      <div className="page-grid page-grid--2">
        <Panel title="IAM Core" eyebrow="Health">
          <Badge
            tone={
              status === 'healthy'
                ? 'success'
                : status === 'unknown'
                  ? 'neutral'
                  : 'danger'
            }
            dot
          >
            {status}
          </Badge>
        </Panel>
        <Panel title="Recent sessions" eyebrow="Access">
          <DataTable<IamSession>
            label="Active sessions"
            rows={sessions.slice(0, 5)}
            rowKey={(session) => session.id}
            empty="No active sessions."
            columns={[
              { key: 'user', header: 'User', cell: (session) => session.user?.email ?? session.userId, sort: sortBy((session) => session.user?.email ?? session.userId) },
              { key: 'ip', header: 'IP', className: 'cell-mono', cell: (session) => session.ipAddress ?? '-', sort: sortBy((session) => session.ipAddress) },
              { key: 'created', header: 'Created', cell: (session) => relativeTime(session.createdAt), sort: sortBy((session) => sortTime(session.createdAt)) },
              { key: 'expires', header: 'Expires', cell: (session) => relativeTime(session.expiresAt), sort: sortBy((session) => sortTime(session.expiresAt)) },
            ]}
          />
        </Panel>
      </div>
    </>
  );
}
