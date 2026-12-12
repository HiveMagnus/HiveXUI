// The suite edition's screens: every product in one UI, in the order the sidebar has always had.
// This table also gives the shared code its types (view keys, link screens): the other editions
// are subsets of it.
import { screen, type ScreenRoute } from '../../lib/route-table';
import { AGENT_360 } from '../sections/agent-360';
import { CHATTERMOST } from '../sections/chattermost';
import { CINDERTRACE } from '../sections/cindertrace';
import { EMBERMEND } from '../sections/embermend';
import { EMBERPATH } from '../sections/emberpath';
import { HIVEMEM } from '../sections/hivemem';
import { HIVESKILLS } from '../sections/hiveskills';
import { INCIDENTS } from '../sections/incidents';
import { INSTALLATION_TOOLS, OVERVIEW } from '../sections/installation';
import { MAGNUS } from '../sections/magnus';
import { OATHWEAVE } from '../sections/oathweave';
import { STUDIO } from '../sections/studio';
import { SYSTEM } from '../sections/system';

export const ROUTES = [
  OVERVIEW, INCIDENTS, ...INSTALLATION_TOOLS, MAGNUS, STUDIO, AGENT_360, ...OATHWEAVE,
  // The browser only calls Oathweave, but every enrollment links an Emberpath key and a HiveMem
  // agent; the coordinator is unusable without both.
  { id: 'actors', product: 'oathweave', title: 'Actors', group: 'Oathweave', icon: 'Key', gate: { all: ['oathweave', 'emberpath', 'hivemem'] },
    access: { product: 'oathweave' }, shellStatus: true, component: screen(() => import('../../pages/actors'), (module) => module.ActorsPage) },
  ...EMBERPATH, ...HIVEMEM, ...HIVESKILLS, EMBERMEND, CINDERTRACE, CHATTERMOST, ...SYSTEM,
] as const satisfies readonly ScreenRoute[];
