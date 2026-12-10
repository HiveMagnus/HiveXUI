import { sharedSources, type AgentSources } from '../../modules/agents/api';
import { magnusSources } from '../../modules/agents/api-magnus';
import { studioSources } from '../../modules/agents/api-studio';

/** Agent 360's reads: the same reads as the suite. The page asks only the products the runtime counts as installed, and for this edition those are the Ops server's. */
export const agentSources: AgentSources = { ...sharedSources, ...magnusSources, ...studioSources };
