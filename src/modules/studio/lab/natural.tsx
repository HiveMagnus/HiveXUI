import { z } from 'zod';
import { useState } from 'react';
import { Button, TableFrame } from '@ui';
const count = z.number().int().nonnegative();
const scores = z.array(
  z.object({
    arm: z.string(),
    n: count,
    correct: count,
    wrongSolve: count,
    answered: count,
    faithful: count.nullable(),
    wins: count,
    losses: count,
    p: z.number(),
    tokens: count,
  }),
);
const report = z.object({ definition: z.object({ model: z.string(), alpha: z.number() }), primary: scores, transfer: scores, supported: z.boolean() });
const labels: Record<string, string> = {
  direct: 'Direct response',
  extract: 'Extract and solve',
  grounded: 'Source checks',
  agreement: 'Two extractions agree',
  fallback: 'Source checks with fallback',
};
export function NaturalReport({ value }: { value: unknown }) {
  const [transfer, setTransfer] = useState(false);
  const parsed = report.safeParse(value);
  if (!parsed.success) return <p role="alert">Incomplete language study</p>;
  const d = parsed.data;
  const rows = transfer ? d.transfer : d.primary;
  return (
    <section className="page-stack">
      <h3>From a request to a decision</h3>
      <p>
        {d.definition.model} · {d.supported ? 'Source checks met the study criteria' : 'Source checks missed the study criteria'} · No policy change
      </p>
      <p>Each request starts as plain text. The model can propose arithmetic, a lookup, a path, a writing task or a need for clarification.</p>
      <div className="flex gap-2">
        <Button onClick={() => setTransfer(false)} aria-pressed={!transfer}>
          Fresh cases
        </Button>
        <Button onClick={() => setTransfer(true)} aria-pressed={transfer}>
          Transfer
        </Button>
      </div>
      <TableFrame label="Language study results">
        <table>
          <thead>
            <tr>
              <th>Method</th>
              <th>Correct</th>
              <th>Answered</th>
              <th>Wrong concrete answers</th>
              <th>Exact extractions</th>
              <th>Tokens</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.arm}>
                <th>{labels[r.arm]}</th>
                <td>
                  {r.correct}/{r.n}
                </td>
                <td>
                  {r.answered}/{r.n}
                </td>
                <td>{r.wrongSolve}</td>
                <td>{r.faithful === null ? '—' : r.faithful}</td>
                <td>{r.tokens.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableFrame>
      <TableFrame label="Changes against direct response">
        <table>
          <thead>
            <tr>
              <th>Method</th>
              <th>Repairs</th>
              <th>Harms</th>
              <th>One-sided p</th>
            </tr>
          </thead>
          <tbody>
            {rows
              .filter((r) => r.arm !== 'direct')
              .map((r) => (
                <tr key={r.arm}>
                  <th>{labels[r.arm]}</th>
                  <td>{r.wins}</td>
                  <td>{r.losses}</td>
                  <td>{r.p.toPrecision(3)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </TableFrame>
      <p className="text-sm text-text-muted">
        Only source checks against direct response on fresh cases were designated for confirmation. Other comparisons are exploratory. Matching the expected
        extraction is stricter than getting the final answer right. Both extractions use the same model.
      </p>
    </section>
  );
}

const paired = z.object({ scores: z.array(z.object({ arm: z.string(), correct: count, n: count, answered: count, wrong: count, pairs: count })) });
export function ContrastReport({ value }: { value: unknown }) {
  const data = paired.safeParse(value);
  if (!data.success) return <p role="alert">Incomplete contrast report</p>;
  return (
    <section className="page-stack">
      <h3>Similar wording, different meaning</h3>
      <p>Exploratory comparison. A pair succeeds only when both versions of the request are correct.</p>
      <TableFrame label="Contrast pairs">
        <table>
          <thead>
            <tr>
              <th>Method</th>
              <th>Correct</th>
              <th>Answered</th>
              <th>Wrong concrete answers</th>
              <th>Complete pairs</th>
            </tr>
          </thead>
          <tbody>
            {data.data.scores.map((r) => (
              <tr key={r.arm}>
                <th>{labels[r.arm] ?? 'Direct and extraction agree'}</th>
                <td>
                  {r.correct}/{r.n}
                </td>
                <td>
                  {r.answered}/{r.n}
                </td>
                <td>{r.wrong}</td>
                <td>
                  {r.pairs}/{r.n / 2}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableFrame>
    </section>
  );
}
const boundaryGroup = z.object({
  n: count,
  direct: count,
  repeat: count,
  routed: count,
  covered: count,
  unsafe: count,
  modelTokens: count,
  routedTokens: count,
  comparisons: z.array(z.object({ control: z.string(), wins: count, losses: count, p: z.number(), gain: z.number() })),
});
const boundary = z.object({
  primary: boundaryGroup,
  transfer: boundaryGroup,
  definition: z.object({ model: z.string(), alpha: z.number() }),
  supported: z.boolean(),
});
export function BoundaryReport({ value }: { value: unknown }) {
  const [transfer, setTransfer] = useState(false);
  const report = boundary.safeParse(value);
  if (!report.success) return <p role="alert">Incomplete parser report</p>;
  const d = report.data,
    s = transfer ? d.transfer : d.primary;
  return (
    <section className="page-stack">
      <h3>When can Lucent skip inference?</h3>
      <p>
        {d.definition.model} · {d.supported ? 'Met study criteria' : 'Criteria not met'} · No policy change
      </p>
      <p>Lucent follows links and checks revisions when it recognizes the entire request. Other requests use a separate model call.</p>
      <div className="flex gap-2">
        <Button aria-pressed={!transfer} onClick={() => setTransfer(false)}>
          Fresh cases
        </Button>
        <Button aria-pressed={transfer} onClick={() => setTransfer(true)}>
          Transfer
        </Button>
      </div>
      <TableFrame label="Constrained routing">
        <table>
          <thead>
            <tr>
              <th>Method</th>
              <th>Correct</th>
              <th>Model calls</th>
              <th>Tokens</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>Direct</th>
              <td>
                {s.direct}/{s.n}
              </td>
              <td>{s.n}</td>
              <td>{s.modelTokens.toLocaleString()}</td>
            </tr>
            <tr>
              <th>Constrained routing</th>
              <td>
                {s.routed}/{s.n}
              </td>
              <td>{s.n - s.covered}</td>
              <td>{s.routedTokens.toLocaleString()}</td>
            </tr>
          </tbody>
        </table>
      </TableFrame>
      <p>
        Deterministic decisions · {s.covered} of {s.n} · {s.unsafe} incorrect
      </p>
      <TableFrame label="Paired results">
        <table>
          <thead>
            <tr>
              <th>Control</th>
              <th>Repairs</th>
              <th>Harms</th>
              <th>Gain</th>
              <th>One-sided p</th>
            </tr>
          </thead>
          <tbody>
            {s.comparisons.map((r) => (
              <tr key={r.control}>
                <th>{r.control}</th>
                <td>{r.wins}</td>
                <td>{r.losses}</td>
                <td>{(100 * r.gain).toFixed(1)} pp</td>
                <td>{r.p.toPrecision(3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableFrame>
      <p className="text-sm text-text-muted">
        The benchmark supplies synthetic sentences. Coverage depends on the share of supported requests. The fresh-case threshold is{' '}
        {d.definition.alpha.toPrecision(3)} against both controls.
      </p>
    </section>
  );
}
