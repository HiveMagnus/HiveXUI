// The Ops edition's screens: the installation, the fleet (Magnus), Studio, identity (Oathweave),
// Embermend and Cindertrace. The products that run on Agent servers have no screen here, so this
// bundle carries none of their pages.
import { screen, type ScreenRoute } from '../../lib/route-table';
import { AGENT_360 } from '../sections/agent-360';
import { CINDERTRACE } from '../sections/cindertrace';
import { EMBERMEND } from '../sections/embermend';
import { INCIDENTS } from '../sections/incidents';
import { INSTALLATION_TOOLS, OVERVIEW } from '../sections/installation';
import { MAGNUS } from '../sections/magnus';
import { OATHWEAVE } from '../sections/oathweave';
import { STUDIO } from '../sections/studio';
import { SYSTEM } from '../sections/system';
import { AGENT_SERVERS } from './agent-servers';

export const ROUTES = [
  OVERVIEW, { ...INCIDENTS, title: 'Oathweave incidents' }, ...INSTALLATION_TOOLS, AGENT_SERVERS, MAGNUS, STUDIO, AGENT_360, ...OATHWEAVE,
  { id: 'actors', product: 'oathweave', title: 'Actors', group: 'Oathweave', icon: 'Key', gate: { all: ['oathweave'] },
    access: { product: 'oathweave' }, component: screen(() => import('../../modules/agent-servers/actors'), (module) => module.OpsActorsPage) },
  EMBERMEND, CINDERTRACE, ...SYSTEM,
] as const satisfies readonly ScreenRoute[];
