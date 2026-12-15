// Magnus, under /fleet. It keeps its own page table (modules/magnus/routes), which this entry is the
// only shared code to read: an edition without Magnus never loads it.
import { screen, type ScreenRoute } from '../../lib/route-table';
import { MAGNUS_NAV, visibleMagnusNav } from '../../modules/magnus/nav';
import { FLEET_PREFIX, toConsolePath } from '../../modules/magnus/paths';
import { hasRoute, matchRoute } from '../../modules/magnus/routes';

export const MAGNUS = { id: 'magnus', product: 'magnus', title: 'Magnus', group: 'Magnus', icon: 'Radar', gate: { all: ['magnus'] },
  prefix: { path: FLEET_PREFIX, ownsQuery: true }, pageMovesToPrefix: true,
  navFor: (context) => (context ? visibleMagnusNav(context) : MAGNUS_NAV).flatMap((section) => section.items.map((item) => ({ label: item.label, icon: item.icon, path: item.path, section: section.label, ...(item.menu ? { menu: item.menu } : {}), ...(item.tabOf ? { tabOf: item.tabOf } : {}) }))),
  path: toConsolePath, address: (path) => (path === '/' ? FLEET_PREFIX : FLEET_PREFIX + path), pageTitle: (path) => matchRoute(path)?.route.title,
  knows: hasRoute,
  component: screen(() => import('../../modules/magnus'), (module) => module.default), loading: 'Loading Magnus…' } as const satisfies ScreenRoute;
