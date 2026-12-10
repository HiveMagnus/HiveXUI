import { screen, type NavIcon, type ProductGate, type ScreenRoute } from '../../lib/route-table';

const OATHWEAVE_GATE: ProductGate = { all: ['oathweave'] };

const Iam = screen(() => import('../../pages/iam'), (module) => module.IamOperationsPage);
const iam = <Id extends `iam-${string}`>(id: Id, title: string, label: string, icon: NavIcon) =>
  ({ id, product: 'oathweave', title, group: 'Oathweave', icon, gate: OATHWEAVE_GATE, nav: [{ label, icon }], access: { product: 'oathweave' }, component: Iam }) as const;

export const OATHWEAVE = [
  iam('iam-overview', 'IAM Overview', 'Overview', 'Dashboard'),
  { id: 'account', product: 'oathweave', title: 'Account security', group: 'Oathweave', icon: 'Key', gate: OATHWEAVE_GATE,
    component: screen(() => import('../../modules/account'), (module) => module.default), loading: 'Loading account security…' },
  iam('iam-users', 'IAM Users', 'Users', 'Key'),
  iam('iam-roles', 'IAM Roles', 'Roles', 'Scroll'),
  iam('iam-service-accounts', 'IAM Service Accounts', 'Service Accounts', 'Server'),
  iam('iam-clients', 'IAM Clients', 'Clients', 'Route'),
  iam('iam-sessions', 'IAM Sessions', 'Sessions', 'Activity'),
  iam('iam-system-users', 'IAM System Users', 'System Users', 'Settings'),
  iam('iam-security', 'IAM Security', 'Security', 'Shield'),
  iam('iam-audit', 'Identity audit', 'Identity audit', 'Book'),
  // The browser only calls Oathweave, but every enrollment links an Emberpath key and a HiveMem
  // agent; the coordinator is unusable without both.
  { id: 'actors', product: 'oathweave', title: 'Actors', group: 'Oathweave', icon: 'Key', gate: { all: ['oathweave', 'emberpath', 'hivemem'] },
    access: { product: 'oathweave' }, shellStatus: true, component: screen(() => import('../../pages/actors'), (module) => module.ActorsPage) },
] as const satisfies readonly ScreenRoute[];
