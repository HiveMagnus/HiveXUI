import { useState } from 'react';
import { z } from 'zod';
import { Button, TableFrame } from '@ui';
const count = z.number().int().nonnegative();
const split = z.object({
  n: count,
  modelSemantic: count.optional(),
  modelUnknown: count.optional(),
  routingSemantic: count.optional(),
  initial: count,
  repeat: count,
  solver: count,
  adaptive: count,
  modelCalls: count,
  baselineTokens: count,
  routedTokens: count,
  comparisons: z.array(z.object({ other: z.string(), repairs: count, harms: count, gain: z.number(), p: z.number() })),
  byMechanism: z.array(z.object({ method: z.string(), n: count, recognized: count, initial: count, adaptive: count })),
});
const report = z.object({
  definition: z.object({ model: z.string(), alpha: z.number() }),
  allowed: z.array(z.string()),
  unsafe: count,
  supported: z.boolean(),
  primary: split,
  transfer: split,
});
const names: Record<string, string> = {
  initial: 'Model alone',
  repeat: 'Model repeat',
  solver: 'Fixed dispatch',
  traverse: 'Follow links',
  recall: 'Versioned lookup',
  abstain: 'Abstain',
  model: 'Language judgment',
  calculate: 'Arithmetic',
};
export function RoutingReport({ value }: { value: unknown }) {
  const [transfer, setTransfer] = useState(false);
  const parsed = report.safeParse(value);
  if (!parsed.success) return <p role="alert">Incomplete routing report</p>;
  const d = parsed.data;
  const s = transfer ? d.transfer : d.primary;
  return (
    <section className="page-stack">
      <h3>Choosing a reasoning method</h3>
      <p>
        {d.definition.model} · {d.supported ? 'Beat both model controls' : 'Threshold not met'} · No policy change
      </p>
      <p>
        Methods selected after 48 development cases · {d.allowed.map((k) => names[k]).join(', ') || 'None'}. Routing errors across all cases · {d.unsafe}
      </p>
      <div className="flex gap-2">
        <Button aria-pressed={!transfer} onClick={() => setTransfer(false)}>
          Fresh cases
        </Button>
        <Button aria-pressed={transfer} onClick={() => setTransfer(true)}>
          Transfer
        </Button>
      </div>
      <TableFrame label="Routing comparisons">
        <table>
          <thead>
            <tr>
              <th>Strategy</th>
              <th>Usable</th>
              <th>Compared with learned routing</th>
              <th>One-sided p</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>Learned routing</th>
              <td>
                {s.adaptive}/{s.n}
              </td>
              <td>Reference</td>
              <td>—</td>
            </tr>
            {s.comparisons.map((c) => (
              <tr key={c.other}>
                <th>{names[c.other]}</th>
                <td>
                  {c.other === 'initial' ? s.initial : c.other === 'repeat' ? s.repeat : s.solver}/{s.n}
                </td>
                <td>
                  {c.repairs} repairs · {c.harms} harms
                </td>
                <td>{c.p.toPrecision(3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableFrame>
      <p>
        Estimated model use with routing · {s.modelCalls} of {s.n} calls · {s.routedTokens.toLocaleString()} of {s.baselineTokens.toLocaleString()} tokens
      </p>
      {s.modelSemantic !== undefined && (
        <p>
          Ignoring format, the model answered {s.modelSemantic}/{s.n} correctly ({s.modelUnknown} unparsed). Routing answered {s.routingSemantic}/{s.n}{' '}
          correctly.
        </p>
      )}
      <TableFrame label="Method by task">
        <table>
          <thead>
            <tr>
              <th>Expected method</th>
              <th>Recognized</th>
              <th>Model alone</th>
              <th>Learned routing</th>
            </tr>
          </thead>
          <tbody>
            {s.byMechanism.map((m) => (
              <tr key={m.method}>
                <th>{names[m.method]}</th>
                <td>
                  {m.recognized}/{m.n}
                </td>
                <td>
                  {m.initial}/{m.n}
                </td>
                <td>
                  {m.adaptive}/{m.n}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableFrame>
      <p className="text-sm text-text-muted">
        Structured inputs supplied by the laboratory. Fixed dispatch uses every applicable solver. Both strategies reuse the first model reply when needed. All
        cases were actually run twice for comparison.
      </p>
    </section>
  );
}
