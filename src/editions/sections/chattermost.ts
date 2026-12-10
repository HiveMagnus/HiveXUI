import { screen, type ScreenRoute } from '../../lib/route-table';

export const CHATTERMOST = { id: 'chat', product: 'chattermost', title: 'ChatterMost', group: 'ChatterMost', icon: 'Messages', gate: { all: ['chattermost'] },
  component: screen(() => import('../../modules/chat'), (module) => module.default), loading: 'Loading chat…' } as const satisfies ScreenRoute;
