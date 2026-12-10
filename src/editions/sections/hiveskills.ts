import { screen, type ScreenRoute } from '../../lib/route-table';

export const HIVESKILLS = [
  { id: 'skills', product: 'hiveskills', title: 'Skills and assignments', group: 'HiveSkills', icon: 'Puzzle', gate: { all: ['hiveskills'] },
    nav: [{ label: 'HiveSkills', icon: 'Puzzle' }], component: screen(() => import('../../modules/skills'), (module) => module.default), loading: 'Loading skills…' },
  // Registry administrators only, as the registry's GET /admin/signatures is; the screen checks it.
  { id: 'skills-signatures', product: 'hiveskills', title: 'Signatures and keys', group: 'HiveSkills', icon: 'Key', gate: { all: ['hiveskills'] },
    nav: [{ label: 'Signatures', icon: 'Key' }], component: screen(() => import('../../modules/skills/signatures'), (module) => module.default), loading: 'Loading signatures…' },
] as const satisfies readonly ScreenRoute[];
