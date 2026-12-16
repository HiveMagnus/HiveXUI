import { useEffect, useRef, useState } from 'react';
import type { EngineeringResult, EngineeringProjects, MemoryProfile } from '@contracts/hivemem.generated';
import { HiveApiError } from '@lib/api-error';
import { MemoryAccess } from '../../components/memory-access';
import { Badge, Button, ConfirmDialog, EmptyState, Field, LoadingRows, PageHeader, Select } from '@ui';
import { api, permits, type Change, type Project } from './api';
import { Records, type Decision } from './records';
import './style.css';

function problem(error: unknown, write: boolean) {
  if (error instanceof HiveApiError) {
    if (error.status === 409)
      return 'The revision changed. Refresh and review the latest evidence before trying again.';
    if (error.status === 401 || error.status === 403 || error.status === 404)
      return 'Engineering memory is disabled or access to this project was denied. Check your project grant.';
    if (error.status === 400) return 'Not saved. Check the approved project identifiers and evidence.';
  }
  return write
    ? 'Save unconfirmed. Refresh to see whether HiveMem recorded the change before trying again.'
    : 'Engineering memory unavailable. Check the server connection and refresh.';
}

export function EngineeringMemoryScreen() {
  return (
    <MemoryAccess>{(profile) => <EngineeringMemory key={profile.agent_id} profile={profile} />}</MemoryAccess>
  );
}

export function EngineeringMemory({ profile }: { profile: MemoryProfile }) {
  // Engineering grants are explicit even for administrators.
  const authorized = profile.scopes.includes('engineering:read');
  const [projects, setProjects] = useState<EngineeringProjects['projects']>();
  const [index, setIndex] = useState(0);
  const [message, setMessage] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!authorized) return;
    let active = true;
    void api
      .projects()
      .then((rows) => {
        if (active) setProjects(rows);
      })
      .catch((error: unknown) => {
        if (!active) return;
        if (error instanceof HiveApiError && error.status === 404) setUnavailable(true);
        else setMessage(problem(error, false));
      });
    return () => {
      active = false;
    };
  }, [authorized, reload]);
  function refresh() {
    setMessage('');
    setUnavailable(false);
    setProjects(undefined);
    setIndex(0);
    setReload((n) => n + 1);
  }
  const selected = projects?.[index];
  return (
    <section className="eng-memory">
      <PageHeader
        title="Engineering memory"
        eyebrow="HiveMem"
        description="Trace a project decision, inspect a checkpoint or review a proposed lesson."
        actions={
          authorized && (
            <Button onClick={refresh} disabled={busy}>
              Refresh projects
            </Button>
          )
        }
      />
      {!authorized ? (
        <EmptyState
          framed
          title="Engineering access required"
          message="Ask the project owner for explicit engineering read access. Ordinary memory access does not include engineering records."
        />
      ) : unavailable ? (
        <EmptyState
          framed
          title="Engineering memory unavailable"
          message="This optional feature requires an enabled HiveMem server and an explicit project grant. Check both, then refresh projects."
        />
      ) : message ? (
        <p role="alert" className="error-banner">
          {message}
        </p>
      ) : !projects ? (
        <LoadingRows />
      ) : selected ? (
        <>
          <div className="eng-project">
            <Field label="Enrolled project">
              <Select
                value={String(index)}
                disabled={busy}
                onChange={(id) => setIndex(Number(id))}
                options={projects.map((p, i) => ({
                  value: String(i),
                  label: p.workspace_id + ' / ' + p.project,
                }))}
              />
            </Field>
            <p>Project access expires {new Date(selected.expires).toLocaleString()}</p>
          </div>
          <ProjectView key={index} project={selected} busy={busy} setBusy={setBusy} />
        </>
      ) : (
        <EmptyState
          framed
          title="No enrolled projects"
          message="No project grants are available for this identity."
        />
      )}
    </section>
  );
}

function ProjectView({
  project,
  busy,
  setBusy,
}: {
  project: Project;
  busy: boolean;
  setBusy: (busy: boolean) => void;
}) {
  const [data, setData] = useState<EngineeringResult>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [decision, setDecision] = useState<Decision>();
  const [attempt, setAttempt] = useState(0);
  const inFlight = useRef(false);
  const live = useRef(true);
  const expires = useRef(project.expires);
  const revoked = useRef(false);
  const timeout = useRef<number | undefined>(undefined);
  function clear() {
    setData(undefined);
    setDecision(undefined);
    setError('');
    setNotice('');
  }
  // A previously rendered grant must not outlive the displayed records.
  function checkExpiry() {
    window.clearTimeout(timeout.current);
    const remaining = expires.current - Date.now();
    if (remaining <= 0) {
      revoked.current = true;
      clear();
      setError('Access or evidence expired. Refresh projects to check your grant and retention limits.');
      return;
    }
    timeout.current = window.setTimeout(checkExpiry, Math.min(remaining, 2147483647));
  }
  function show(result: EngineeringResult) {
    const deadline = (row: EngineeringResult['tasks'][number] | EngineeringResult['lessons'][number]) =>
      Math.min(row.expires, row.updated + result.retention_days * 86400000);
    expires.current = Math.min(
      project.expires,
      result.expires,
      ...result.tasks.map(deadline),
      ...result.lessons.map(deadline),
      result.indexed_at && result.facts.length
        ? result.indexed_at + result.retention_days * 86400000
        : Infinity,
    );
    setData(result);
    checkExpiry();
  }
  useEffect(() => {
    live.current = true;
    let active = true;
    revoked.current = false;
    expires.current = project.expires;
    checkExpiry();
    if (!revoked.current)
      void api
        .inspect(project)
        .then((result) => {
          if (active && !revoked.current) show(result);
        })
        .catch((failure: unknown) => {
          if (active && !revoked.current) setError(problem(failure, false));
        });
    return () => {
      live.current = false;
      active = false;
      window.clearTimeout(timeout.current);
    };
  }, [project, attempt]);
  function refresh() {
    clear();
    setAttempt((t) => t + 1);
  }
  async function save(change: Change) {
    if (
      !data ||
      inFlight.current ||
      revoked.current ||
      Date.now() >= expires.current ||
      !permits(data, change.action)
    )
      return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    let acknowledged = false;
    try {
      const ack = await api.save(data, change);
      acknowledged = true;
      if (!live.current || revoked.current) return;
      const result = await api.inspect(project);
      if (!live.current || revoked.current) return;
      if (result.repository !== data.repository || result.sequence < ack.sequence)
        throw new Error('Stale confirmation');
      show(result);
      if (!revoked.current) setNotice('Saved. Showing project revision ' + result.sequence + '.');
    } catch (failure) {
      if (live.current && !revoked.current) {
        setData(undefined);
        setError(
          acknowledged
            ? 'Saved, but the latest project is unavailable. Refresh to verify the result.'
            : problem(failure, true),
        );
      }
    } finally {
      inFlight.current = false;
      if (live.current) {
        setBusy(false);
        setDecision(undefined);
      }
    }
  }
  return (
    <>
      <div className="inline-actions">
        {data && (
          <>
            <Badge tone="accent">Revision {data.sequence}</Badge>
            <Badge>Synthetic</Badge>
            <span>
              Retained for {data.retention_days} {data.retention_days === 1 ? 'day' : 'days'}
            </span>
          </>
        )}
        <Button size="sm" onClick={refresh} disabled={busy}>
          Refresh evidence
        </Button>
      </div>
      {error && (
        <p className="error-banner" role="alert">
          {error}
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      {!error && !data && <LoadingRows />}
      {data && <Records key={data.sequence} view={data} onDecision={setDecision} />}
      <ConfirmDialog
        open={!!decision}
        title={decision ? decision.label + '?' : 'Confirm change'}
        message={decision?.message ?? ''}
        confirmLabel={decision?.label ?? 'Confirm'}
        tone={decision?.tone ?? 'primary'}
        loading={busy}
        onCancel={() => {
          if (!busy) setDecision(undefined);
        }}
        onConfirm={() => {
          if (decision) void save(decision.change);
        }}
      />
    </>
  );
}
