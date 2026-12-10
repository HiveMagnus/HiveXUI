// The Agents edition's screens: an Agent server's own installation and the products that run on
// it (Emberpath, HiveMem, HiveSkills, ChatterMost). Magnus, Studio and identity are on the Ops
// server, so this bundle carries none of their pages.
import type { ScreenRoute } from '../../lib/route-table';
import { AGENT_360 } from '../sections/agent-360';
import { CHATTERMOST } from '../sections/chattermost';
import { EMBERPATH } from '../sections/emberpath';
import { HIVEMEM } from '../sections/hivemem';
import { HIVESKILLS } from '../sections/hiveskills';
import { INSTALLATION_TOOLS, OVERVIEW } from '../sections/installation';
import { SYSTEM } from '../sections/system';

export const ROUTES = [
  OVERVIEW, ...INSTALLATION_TOOLS, AGENT_360, ...EMBERPATH, ...HIVEMEM, ...HIVESKILLS, CHATTERMOST, ...SYSTEM,
] as const satisfies readonly ScreenRoute[];
