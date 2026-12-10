import { screen, type ScreenRoute } from '../../lib/route-table';

// Both show installation-level content, so every edition has them; their Emberpath panels appear
// only with Emberpath.
export const SYSTEM = [
  { id: 'docs', product: 'hive', title: 'API Docs', group: 'System', icon: 'Book', access: { product: 'emberpath', permission: 'router:admin:read' },
    shellRefresh: true, shellStatus: true, component: screen(() => import('../../pages/docs'), (module) => module.DocsPage) },
  { id: 'settings', product: 'hive', title: 'Settings', group: 'System', icon: 'Settings', access: { product: 'emberpath', permission: 'router:settings:read' },
    shellRefresh: true, shellStatus: true, component: screen(() => import('../../pages/settings'), (module) => module.SettingsScreen) },
] as const satisfies readonly ScreenRoute[];
