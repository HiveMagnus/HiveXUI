import { AGENT_PAGES, AGENT_SOURCES } from '../../lib/route-pages';
import { matchSubroute, screen, type ScreenRoute } from '../../lib/route-table';
import { AGENTS_PREFIX } from '../../modules/agents/paths';

// Joins what every product knows about one agent. It has no sidebar entry: agent pages link to it.
// Every edition has it, over the products that edition has: the gate asks the runtime, which
// counts only those (lib/runtime `productInstalled`).
export const AGENT_360 = { id: 'agents', product: 'hive', linkKey: 'agents', title: 'Agent 360', group: 'Hive', icon: 'Radar', gate: { any: AGENT_SOURCES },
  prefix: { path: AGENTS_PREFIX, ownsQuery: true }, subroutes: AGENT_PAGES, nav: [],
  pageTitle: (path) => matchSubroute(AGENTS_PREFIX, AGENT_PAGES, path)?.page.title,
  component: screen(() => import('../../modules/agents'), (module) => module.default), loading: 'Loading the agent…' } as const satisfies ScreenRoute;
