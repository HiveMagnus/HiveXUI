import { useState } from 'react';
import { z } from 'zod';
import { Button, TableFrame } from '@ui';

const count = z.number().int().nonnegative();
const pair = z.object({ repairs: count, harms: count, p: z.number().min(0).max(1), gain: z.number() });
const group = z.object({
  scores: z.array(
    z.object({
      strategy: z.string(),
      usable: count,
      n: count,
      semantic: count,
      format: count,
      unparsed: count,
      calls: count,
      tokens: count.nullable(),
      interval: z.object({ lower: z.number(), upper: z.number() }).nullable(),
    }),
  ),
  selective: pair,
  matched: pair,
  repeat: pair,
  always: pair,
});
const report = z.object({
  definition: z.object({ alpha: z.number(), model: z.string() }),
  primary: group,
  transfer: group,
  conflict: group,
  consistent: group,
  complete: z.boolean(),
  supported: z.boolean(),
});
const filtered = group.omit({ selective: true, matched: true, always: true }).extend({ original: pair, sham: pair });
const filterReport = report.omit({ conflict: true, consistent: true }).extend({ primary: filtered, transfer: filtered });
const labels: Record<string, string> = {
  initial: 'First answer',
  original: 'All records',
  filter: 'Remove expired',
  sham: 'Remove comments',
  repeat: 'Identical repeat',
  neutral: 'Always review',
  reorient: 'Always reorient',
  matched: 'Neutral on conflict',
  selective: 'Reorient on conflict',
};
const sections = { primary: 'Fresh cases', transfer: 'Transfer', conflict: 'Conflicting records', consistent: 'Consistent records' };
export function SelectiveReport({ value }: { value: unknown }) {
  const [section, setSection] = useState<keyof typeof sections>('primary');
  const parsed = z.union([report, filterReport]).safeParse(value);
  if (!parsed.success) return <p role="alert">Selective review report unavailable.</p>;
  const data = parsed.data;
  const filtering = !('conflict' in data);
  const rows = section === 'primary' || section === 'transfer' ? data[section] : 'conflict' in data ? data[section] : data.primary;
  const comparisons =
    'sham' in rows
      ? ([
          ['Filter vs all records', rows.original],
          ['Filter vs remove comments', rows.sham],
          ['Identical repeat vs all records', rows.repeat],
        ] as const)
      : ([
          ['Selective vs first answer', rows.selective],
          ['Selective vs neutral on conflict', rows.matched],
          ['Selective vs always reorient', rows.always],
          ['Identical repeat vs first answer', rows.repeat],
        ] as const);
  return (
    <section className="page-stack">
      <h3>{filtering ? 'Does filtering expired records help?' : 'When does a second pass help?'}</h3>
      <p>
        {data.definition.model} · {data.supported ? 'Supported in this study' : data.complete ? 'Threshold not met' : 'Incomplete scoring'} · No policy change
      </p>
      <p>
        {filtering
          ? 'Compare removing expired links with removing equal numbers of comment rows. Only sources with a unique current record qualify.'
          : 'Review only when the exact reference has conflicting records. Both review conditions receive the same first choice. The neutral control uses the same number of calls.'}
      </p>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(sections) as Array<keyof typeof sections>)
          .filter((k) => k in data)
          .map((k) => (
            <Button key={k} aria-pressed={section === k} onClick={() => setSection(k)}>
              {sections[k]}
            </Button>
          ))}
      </div>
      <TableFrame label="Review strategy outcomes">
        <table>
          <thead>
            <tr>
              <th>Strategy</th>
              <th>Usable</th>
              <th>95% interval</th>
              <th>Meaning correct</th>
              <th>Format</th>
              <th>Unparsed</th>
              <th>Calls</th>
              <th>Tokens</th>
            </tr>
          </thead>
          <tbody>
            {rows.scores.map((s) => (
              <tr key={s.strategy}>
                <th>{labels[s.strategy] ?? s.strategy}</th>
                <td>
                  {s.usable}/{s.n}
                </td>
                <td>{s.interval ? Math.round(s.interval.lower * 100) + '–' + Math.round(s.interval.upper * 100) + '%' : '—'}</td>
                <td>{s.semantic}</td>
                <td>{s.format}</td>
                <td>{s.unparsed}</td>
                <td>{s.calls}</td>
                <td>{s.tokens?.toLocaleString() ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableFrame>
      <TableFrame label="Matched gains and losses">
        <table>
          <thead>
            <tr>
              <th>Comparison</th>
              <th>Repairs</th>
              <th>Harms</th>
              <th>Gain</th>
              <th>One-sided p</th>
            </tr>
          </thead>
          <tbody>
            {comparisons.map(([name, r]) => (
              <tr key={name}>
                <th>{name}</th>
                <td>{r.repairs}</td>
                <td>{r.harms}</td>
                <td>{(100 * r.gain).toFixed(1)} pp</td>
                <td>{r.p.toPrecision(3)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableFrame>
      <p className="text-sm text-text-muted">
        Only the first two comparisons on fresh cases determine statistical support at {data.definition.alpha.toPrecision(3)}. Each must gain at least five
        percentage points and improve on transfer. Subgroups are descriptive. Call totals include the initial answer where used.
      </p>
    </section>
  );
}
