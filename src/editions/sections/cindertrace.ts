import { CINDERTRACE_PAGES, SECURITY_PREFIX } from '../../lib/route-pages';
import { matchSubroute, prefixed, screen, underPrefix, type ScreenRoute } from '../../lib/route-table';

// Cindertrace also uses ?page= for its own pagination, but an available ?page= view wins over its path.
export const CINDERTRACE = { id: 'security', product: 'cindertrace', title: 'Cindertrace', group: 'Cindertrace', icon: 'ScanSearch', gate: { all: ['cindertrace'] },
  prefix: { path: SECURITY_PREFIX, ownsQuery: false }, subroutes: CINDERTRACE_PAGES, nav: prefixed(SECURITY_PREFIX, CINDERTRACE_PAGES),
  // ?page=security has always opened the overview at the root address.
  path: (pathname) => (underPrefix(pathname, SECURITY_PREFIX) ? pathname.replace(/\/+$/, '') : SECURITY_PREFIX),
  pageTitle: (path) => matchSubroute(SECURITY_PREFIX, CINDERTRACE_PAGES, path)?.page.title,
  component: screen(() => import('../../modules/security'), (module) => module.default), loading: 'Loading security…' } as const satisfies ScreenRoute;
