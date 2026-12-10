import { STUDIO_PAGES } from '../../lib/route-pages';
import { prefixed, screen, type ScreenRoute } from '../../lib/route-table';
import { openStudio, STUDIO_PREFIX } from '../../modules/studio/paths';

// Its entries open the fullscreen page at /studio, so they never become the current page in the shell.
export const STUDIO = { id: 'studio', product: 'ardentstudio', title: 'Studio', group: 'Studio', icon: 'Workflow', gate: { all: ['ardentstudio'] },
  prefix: { path: STUDIO_PREFIX, ownsQuery: true }, fullscreen: true, subroutes: STUDIO_PAGES, nav: prefixed(STUDIO_PREFIX, STUDIO_PAGES),
  open: openStudio,
  component: screen(() => import('../../modules/studio'), (module) => module.default) } as const satisfies ScreenRoute;
