import { NaturalReport, BoundaryReport, ContrastReport } from './natural';
import { RoutingReport } from './routing';
import { SelectiveReport } from './selective';
import { Campaign } from './campaign';
import { useState } from 'react';
import { z } from 'zod';
import { Button, TableFrame } from '@ui';

const views = {
  'Development episode': ['assay_summary', 'observation', 'belief', 'belief_revision', 'predictions', 'decision', 'interrupted', 'rollback', 'transfer'],
  'Experiment ledger': [
    'experiment_attempt',
    'definition',
    'candidate_strategy',
    'candidate_rejected',
    'analysis_lock',
    'reveal',
    'usage',
    'decision',
    'interrupted',
  ],
  'Dependency graph': ['candidate_strategy', 'analysis_lock', 'resolution', 'workspace_result', 'response', 'call_error', 'decision'],
  'Drift monitor': ['drift', 'monitor', 'diagnostic_outcome', 'discrepancy'],
  'Workspace experiments': ['workspace', 'workspace_receipt', 'attention', 'workspace_result', 'assay_summary'],
};
type Entry = { sequence: number; kind: string; detail: unknown };
const payload = (e: Entry) => z.record(z.string(), z.unknown()).safeParse(e.detail).data ?? {};
const totals = z.record(z.string(), z.object({ answered: z.number(), correct: z.number() }));
export function Episode({ events }: { events: Entry[] }) {
  const [view, setView] = useState<keyof typeof views>('Development episode');
  const [selected, select] = useState<number>();
  const rows = events.map((e) => ({ ...e, kind: e.kind.replace(/^lucent_/, '') }));
  const visible = rows.filter((e) => views[view].includes(e.kind));
  const current = visible.find((e) => e.sequence === selected) ?? visible.at(-1);
  const summary = rows.find((e) => e.kind === 'assay_summary');
  const results = totals.safeParse(summary && payload(summary).totals);
  const boundary = rows.find((e) => e.kind === 'boundary_summary');
  if (boundary) return <BoundaryReport value={boundary.detail} />;
  const contrast = rows.find((e) => e.kind === 'contrast_summary');
  if (contrast) return <ContrastReport value={contrast.detail} />;
  const natural = rows.find((e) => e.kind === 'natural_summary');
  if (natural) return <NaturalReport value={natural.detail} />;
  const routing = rows.find((e) => e.kind === 'routing_summary');
  if (routing) return <RoutingReport value={routing.detail} />;
  const selective = rows.find((e) => e.kind === 'selective_summary' || e.kind === 'filtering_summary');
  if (selective) return <SelectiveReport value={selective.detail} />;
  const experiment = rows.find((e) => ['campaign_summary', 'simulation_summary', 'replay_summary'].includes(e.kind));
  if (experiment) return <Campaign value={experiment.detail} />;
  if (!rows.some((e) => ['experiment_attempt', 'analysis_lock', 'assay_summary'].includes(e.kind))) return null;
  const before = rows.filter((e) => current && e.sequence < current.sequence);
  const related =
    current &&
    before.filter((e) => {
      if (['response', 'call_error', 'workspace_result'].includes(current.kind))
        return (
          e.kind === 'request' &&
          typeof payload(current).call === 'number' &&
          payload(e).call === payload(current).call &&
          payload(e).batch === payload(current).batch &&
          payload(e).stage === payload(current).stage
        );
      if (current.kind === 'resolution') return e.kind === 'analysis_lock';
      if (current.kind === 'decision') return ['reveal', 'drift', 'assay_summary'].includes(e.kind);
      return current.kind === 'analysis_lock' && ['definition', 'candidate_strategy'].includes(e.kind);
    });
  const last = (kind: string) => [...rows].reverse().find((e) => e.kind === kind);
  const decision = last('decision');
  const data = decision ? payload(decision) : {};
  const assessment = z.object({ status: z.string(), reasons: z.array(z.string()).optional() }).safeParse(data.result);
  const measurements = last('drift');
  const drift = z
    .array(
      z.object({
        metric: z.string(),
        before: z.number().nullable(),
        after: z.number().nullable(),
        adverse: z.boolean().nullable(),
      }),
    )
    .safeParse(measurements && payload(measurements).dimensions);
  const attempt = last('experiment_attempt');
  const ledger = z.object({ index: z.number(), alpha: z.number(), question: z.string() }).safeParse(attempt && payload(attempt));
  const lock = last('analysis_lock');
  const aborted = last('interrupted');
  const scores = rows.filter((e) => e.kind === 'resolution' || e.kind === 'workspace_result');
  const verdict = aborted ? 'Interrupted' : assessment.success ? assessment.data.status : summary ? 'Observation only' : 'Awaiting decision';
  return (
    <section className="my-4">
      <h3>Development evidence</h3>
      <div className="my-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        {Object.entries({
          Decision: verdict,
          Analysis: lock ? 'Locked' : 'Unavailable',
          Outcomes: scores.length,
          Policy: data.activated === true ? 'Activated' : 'No activation',
        }).map(([key, value]) => (
          <div key={key} className="rounded-lg border border-border p-3">
            <span className="text-sm text-text-muted">{key}</span>
            <div className="font-semibold">{value}</div>
          </div>
        ))}
      </div>
      {assessment.success && assessment.data.reasons?.length ? <p>{assessment.data.reasons.join(' · ')}</p> : null}
      <div className="flex flex-wrap gap-2">
        {(Object.keys(views) as Array<keyof typeof views>).map((name) => (
          <Button
            key={name}
            aria-pressed={view === name}
            variant={view === name ? 'primary' : undefined}
            onClick={() => {
              setView(name);
              select(undefined);
            }}
          >
            {name}
          </Button>
        ))}
      </div>
      <h4 className="my-3">{view}</h4>
      {view === 'Experiment ledger' && ledger.success && (
        <p>
          {ledger.data.question} · Attempt {ledger.data.index} · Significance threshold {ledger.data.alpha.toPrecision(3)}
        </p>
      )}
      {view === 'Drift monitor' && drift.success && (
        <TableFrame label="Matched measures">
          <table>
            <thead>
              <tr>
                <th>Measure</th>
                <th>Baseline</th>
                <th>Candidate</th>
                <th>Direction</th>
              </tr>
            </thead>
            <tbody>
              {drift.data.map((row) => (
                <tr key={row.metric}>
                  <th>{row.metric}</th>
                  <td>{row.before?.toFixed(3) ?? '—'}</td>
                  <td>{row.after?.toFixed(3) ?? '—'}</td>
                  <td>{row.adverse === null ? 'Unavailable' : row.adverse ? 'Worse' : 'Stable or better'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
      )}
      {view === 'Workspace experiments' && results.success && (
        <TableFrame label="Workspace condition outcomes">
          <table>
            <thead>
              <tr>
                <th>Condition</th>
                <th>Answered</th>
                <th>Correct</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(results.data).map(([key, r]) => (
                <tr key={key}>
                  <th>{key}</th>
                  <td>{r.answered}</td>
                  <td>{r.correct}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
      )}
      {current ? (
        <>
          <select aria-label="Episode record" value={current.sequence} onChange={(event) => select(Number(event.target.value))}>
            {visible.map((e) => (
              <option key={e.sequence} value={e.sequence}>
                #{e.sequence} · {e.kind.replaceAll('_', ' ')}
              </option>
            ))}
          </select>
          {view === 'Dependency graph' && (
            <>
              <p>Recorded dependencies show provenance. They do not establish causal influence.</p>
              {related?.length ? (
                related.map((e) => (
                  <details key={e.sequence}>
                    <summary className="my-3 cursor-pointer">
                      <span className="rounded-lg border border-border p-2">
                        #{e.sequence} {e.kind}
                      </span>{' '}
                      →{' '}
                      <span className="rounded-lg border border-border p-2">
                        #{current.sequence} {current.kind}
                      </span>
                    </summary>
                    <pre className="whitespace-pre-wrap break-all">{JSON.stringify(e.detail, null, 2)}</pre>
                  </details>
                ))
              ) : (
                <p>No linked evidence available.</p>
              )}
            </>
          )}
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-all">{JSON.stringify(current.detail, null, 2)}</pre>
        </>
      ) : (
        <p>No measurements available for this view.</p>
      )}
    </section>
  );
}
