import { sharedSources, type AgentSources } from '../../modules/agents/api';
import { magnusSources } from '../../modules/agents/api-magnus';
import { studioSources } from '../../modules/agents/api-studio';

/** Agent 360's reads: every product. */
export const agentSources: AgentSources = { ...sharedSources, ...magnusSources, ...studioSources };
