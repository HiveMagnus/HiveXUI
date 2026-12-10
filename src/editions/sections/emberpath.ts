import { screen, type NavIcon, type ProductGate, type Screen, type ScreenRoute } from '../../lib/route-table';

const EMBERPATH_GATE: ProductGate = { all: ['emberpath'] };
const emberpath = <Id extends string>(id: Id, title: string, icon: NavIcon, permission: string, component: Screen, shell: Pick<ScreenRoute, 'shellRefresh' | 'shellStatus'>) =>
  ({ id, product: 'emberpath', title, group: 'Emberpath', icon, gate: EMBERPATH_GATE, access: { product: 'emberpath', permission }, component, ...shell }) as const;

export const EMBERPATH = [
  emberpath('routers', 'Routers', 'Dashboard', 'router:routing:read', screen(() => import('../../pages/routers'), (module) => module.RoutersPage), { shellRefresh: true, shellStatus: true }),
  emberpath('providers', 'Providers', 'Server', 'router:providers:read', screen(() => import('../../pages/providers'), (module) => module.ProvidersPage), { shellRefresh: true, shellStatus: true }),
  emberpath('routing', 'Routing', 'Workflow', 'router:routing:read', screen(() => import('../../pages/routing'), (module) => module.RoutingPage), { shellRefresh: true, shellStatus: true }),
  emberpath('testing', 'Testing', 'Hexagon', 'router:testing:read', screen(() => import('../../pages/testing'), (module) => module.TestingPage), { shellRefresh: true, shellStatus: true }),
  emberpath('traces', 'Traces', 'Activity', 'router:admin:read', screen(() => import('../../pages/traces'), (module) => module.TracesPage), { shellStatus: true }),
  emberpath('keys', 'API Keys', 'Key', 'router:keys:read', screen(() => import('../../pages/keys'), (module) => module.KeysPage), { shellRefresh: true, shellStatus: true }),
  emberpath('audit', 'Routing audit', 'Scroll', 'router:admin:read', screen(() => import('../../pages/audit'), (module) => module.AuditPage), { shellStatus: true }),
] as const satisfies readonly ScreenRoute[];
