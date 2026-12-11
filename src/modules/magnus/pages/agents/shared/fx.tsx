import type { ReactNode } from 'react';
import type { Tone } from '@ui';
import { FxPanel, Gauge } from '../../../effects';

/** The hero of an overview: a real ratio on a lit gauge, beside its figures. An empty fleet shows a dash. */
export function PostureHero({ label, sublabel, value, max, children }: { label: string; sublabel: string; value: number | null; max: number; children: ReactNode }) {
  const empty = value === null || max === 0;
  const tone: Tone | undefined = empty ? 'neutral' : undefined;
  return (
    <FxPanel hero interactive={false}>
      <div className="flex flex-wrap items-center gap-6">
        <Gauge value={empty ? null : value} max={max || 1} higherIsBetter label={label} sublabel={sublabel} tone={tone} {...(empty ? {} : { display: `${value}/${max}` })} />
        <div className="grid min-w-0 flex-1 basis-64 grid-cols-2 gap-3 lg:grid-cols-[repeat(auto-fit,minmax(10rem,1fr))]">{children}</div>
      </div>
    </FxPanel>
  );
}
