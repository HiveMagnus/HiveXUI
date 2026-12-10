// The installation's own screens, which every edition has: the overview, the inbox, the setup
// checklist and the installed software.
import { screen, type ScreenRoute } from '../../lib/route-table';

export const OVERVIEW = { id: 'hive', product: 'hive', title: 'Hive', group: 'Hive', icon: 'Dashboard', nav: [{ label: 'Installation', icon: 'Dashboard' }],
  component: screen(() => import('../../modules/suite'), (module) => module.default), loading: 'Checking products…' } as const satisfies ScreenRoute;

export const INSTALLATION_TOOLS = [
  // Notable events from every installed product that serves a HiveEvent feed, merged in one list.
  // The header bell opens the same list in a drawer.
  { id: 'inbox', product: 'hive', title: 'Inbox', group: 'Hive', icon: 'Bell',
    component: screen(() => import('../../modules/inbox'), (module) => module.default), loading: 'Loading the inbox…' },
  // The first-run setup checklist, for administrators. It has no sidebar entry: the header nudge
  // opens it while a step is pending.
  { id: 'setup', product: 'hive', title: 'Setup', group: 'Hive', icon: 'Settings', nav: [],
    component: screen(() => import('../../modules/setup'), (module) => module.default), loading: 'Loading the setup checklist…' },
  // Pins beside what the hosts run, for administrators. No sidebar entry: the Installation overview links to it.
  { id: 'software', product: 'hive', title: 'Installed software', group: 'Hive', icon: 'Server', nav: [],
    component: screen(() => import('../../modules/software'), (module) => module.default), loading: 'Reading the installed software…' },
] as const satisfies readonly ScreenRoute[];
