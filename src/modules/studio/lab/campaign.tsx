import { z } from 'zod';
import { Button, TableFrame } from '@ui';
import { useState } from 'react';
const count = z.number().int().nonnegative();
const arm = z.object({ arm: z.string(), n: count, usable: count, semantic: count, format: count, unparsed: count, tokens: count.nullable(), ms: count });
const pair = z.object({ comparator: z.string(), wins: count, losses: count, gain: z.number(), p: z.number() });
const selection = z.object({
  family: z.string(),
  selected: z.string(),
  choices: z.array(z.object({ op: z.string(), estimate: z.number(), matched: count, wins: count, losses: count })),
});
const schema = z.object({
  progress: z.object({ status: z.string(), completed: count, maximum: count }),
  summaries: z.array(
    z.object({
      stage: z.string(),
      arms: z.array(arm),
      audit: z.array(z.object({ changed: z.boolean(), matched: count, repairs: count, harms: count })).optional(),
    }),
  ),
  controller: z.object({ evidence: z.array(selection) }).nullable(),
  decision: z
    .object({ eligible: z.boolean(), complete: z.boolean(), pairedTests: z.array(pair), retained: z.array(pair), regressions: z.array(z.string()) })
    .nullable(),
});
const simulation = z.object({
  conditions: z.array(z.object({ arm: z.string(), correct: count, n: count, unparsed: count, predictions: count, errors: count })),
});
const replay = z.object({
  stable: z.boolean(),
  rows: z.array(z.object({ op: z.string(), score: z.object({ normalized: z.string().nullable(), classification: z.string() }) })),
});
const percent = (v: number) => (100 * v).toFixed(1) + '%';
export function Campaign({ value }: { value: unknown }) {
  const [stage, setStage] = useState('');
  const report = schema.safeParse(value);
  if (!report.success) {
    const sim = simulation.safeParse(value);
    if (sim.success)
      return (
        <TableFrame label="State simulation">
          <table>
            <thead>
              <tr>
                <th>Condition</th>
                <th>Final correct</th>
                <th>Transition errors</th>
                <th>Unparsed</th>
              </tr>
            </thead>
            <tbody>
              {sim.data.conditions.map((c) => (
                <tr key={c.arm}>
                  <th>{c.arm}</th>
                  <td>
                    {c.correct}/{c.n}
                  </td>
                  <td>{c.predictions ? c.errors + '/' + c.predictions : '—'}</td>
                  <td>{c.unparsed}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
      );
    const r = replay.safeParse(value);
    return r.success ? (
      <section>
        <h4>{r.data.stable ? 'Reproducible baseline' : 'Unstable baseline · no inference'}</h4>
        {r.data.rows.map((row, i) => (
          <p key={i}>
            {row.op} · {row.score.normalized ?? '—'} · {row.score.classification}
          </p>
        ))}
      </section>
    ) : (
      <p>Incomplete experiment report</p>
    );
  }
  const { summaries, controller, decision, progress } = report.data;
  const selected = summaries.find((s) => s.stage === stage) ?? summaries.at(-1);
  return (
    <section className="page-stack">
      <h3>Adaptive metacognition</h3>
      <p>
        {progress.status} · {progress.completed} / {progress.maximum} evaluations ·{' '}
        {decision?.eligible
          ? 'Eligible for review'
          : decision && !decision.complete
            ? 'Incomplete evidence'
            : decision
              ? 'Baseline retained'
              : 'Observation only'}
      </p>
      <div className="flex flex-wrap gap-2">
        {summaries.map((s) => (
          <Button key={s.stage} aria-pressed={selected === s} onClick={() => setStage(s.stage)}>
            {s.stage}
          </Button>
        ))}
      </div>
      {selected && (
        <TableFrame label="Condition accuracy and cost">
          <table>
            <thead>
              <tr>
                <th>Condition</th>
                <th>Usable</th>
                <th>Meaning correct</th>
                <th>Format</th>
                <th>Unparsed</th>
                <th>Tokens</th>
                <th>Mean time</th>
              </tr>
            </thead>
            <tbody>
              {selected.arms.map((a) => (
                <tr key={a.arm}>
                  <th>{a.arm}</th>
                  <td>
                    <meter min={0} max={a.n} value={a.usable} /> {a.usable}/{a.n}
                  </td>
                  <td>{a.semantic}</td>
                  <td>{a.format}</td>
                  <td>{a.unparsed}</td>
                  <td>{a.tokens?.toLocaleString() ?? '—'}</td>
                  <td>{a.n ? Math.round(a.ms / a.n) + ' ms' : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableFrame>
      )}
      {selected?.audit && (
        <div>
          <h4>Paired outcomes against baseline</h4>
          {selected.audit.map((row) => (
            <p key={String(row.changed)}>
              {row.changed ? 'Intervention' : 'Unchanged operation'} · {row.matched} cases · {row.repairs} repairs · {row.harms} harms
            </p>
          ))}
          <p className="text-sm text-text-muted">Changes under the same operation estimate response variability. This diagnostic does not affect promotion.</p>
        </div>
      )}
      {controller && (
        <>
          <h4>Intervention effectiveness</h4>
          <p>Estimated change in usable answers from development data. Select a cell for matched outcomes.</p>
          <TableFrame label="Paired intervention estimates">
            <table>
              <thead>
                <tr>
                  <th>Family</th>
                  {controller.evidence[0]?.choices.map((c) => (
                    <th key={c.op}>{c.op}</th>
                  ))}
                  <th>Selected</th>
                </tr>
              </thead>
              <tbody>
                {controller.evidence.map((e) => (
                  <tr key={e.family}>
                    <th>{e.family}</th>
                    {e.choices.map((c) => (
                      <td key={c.op} className={c.estimate === 0 ? '' : c.estimate > 0 ? 'bg-success-soft' : 'bg-danger-soft'}>
                        <details>
                          <summary>{percent(c.estimate)}</summary>
                          {c.wins} repairs · {c.losses} harms · {c.matched} pairs
                        </details>
                      </td>
                    ))}
                    <td>{e.selected}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableFrame>
        </>
      )}
      {decision && (
        <>
          <h4>Adaptive controller comparisons</h4>
          <p>Regression flags · {decision.regressions.join(', ') || 'None'}</p>
          <TableFrame label="Independent comparison">
            <table>
              <thead>
                <tr>
                  <th>Control</th>
                  <th>Repairs</th>
                  <th>Harms</th>
                  <th>Net gain</th>
                  <th>One-sided p</th>
                  <th>Transfer gain</th>
                </tr>
              </thead>
              <tbody>
                {decision.pairedTests.map((p, i) => (
                  <tr key={p.comparator}>
                    <th>{p.comparator}</th>
                    <td>{p.wins}</td>
                    <td>{p.losses}</td>
                    <td>{percent(p.gain)}</td>
                    <td>{p.p.toPrecision(3)}</td>
                    <td>{decision.retained[i] ? percent(decision.retained[i]!.gain) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableFrame>
        </>
      )}
    </section>
  );
}
