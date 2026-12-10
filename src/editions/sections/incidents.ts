import { screen, type ScreenRoute } from '../../lib/route-table';

// Correlates failures from whichever of these products is present; each source is optional.
export const INCIDENTS = { id: 'incidents', product: 'hive', title: 'Hive incidents', group: 'Hive', icon: 'Alert', gate: { any: ['emberpath', 'oathweave', 'hivemem'] },
  access: { product: 'emberpath', permission: 'router:admin:read' }, shellStatus: true,
  component: screen(() => import('../../pages/incidents'), (module) => module.IncidentsPage) } as const satisfies ScreenRoute;
