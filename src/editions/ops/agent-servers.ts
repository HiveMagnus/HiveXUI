import { screen, type ScreenRoute } from '../../lib/route-table';

export const AGENT_SERVERS = {
  id: 'agent-servers',
  product: 'oathweave',
  title: 'Agent servers',
  group: 'Hive',
  icon: 'Server',
  gate: { all: ['oathweave'] },
  access: { product: 'oathweave' },
  component: screen(() => import('../../modules/agent-servers'), module => module.AgentServersPage),
  loading: 'Loading Agent servers…',
} as const satisfies ScreenRoute;
