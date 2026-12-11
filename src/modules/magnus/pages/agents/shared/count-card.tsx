import type { ReactNode } from 'react';
import { StatCard, type Tone } from '@ui';
import { AnimatedNumber } from '../../../effects';

/** A counted figure in the shared StatCard. `value` is null while it is unknown; a zero keeps the plain tone. */
export function CountCard({ icon, label, value, tone = 'accent' }: { icon: ReactNode; label: string; value: number | null; tone?: Tone }) {
  // A zero is nothing to shout about, whatever the tile's color would mean.
  return <StatCard icon={icon} label={label} tone={value !== null && value > 0 ? tone : 'neutral'} value={<AnimatedNumber value={value} />} footer={false} />;
}
