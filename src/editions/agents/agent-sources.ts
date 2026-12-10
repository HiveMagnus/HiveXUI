import { absentMagnus, absentStudio, sharedSources, type AgentSources } from '../../modules/agents/api';

/**
 * Agent 360's reads on an Agent server. Magnus and Studio are on the Ops server, so the page shows
 * them as not installed and never asks; a read that is asked anyway fails.
 */
export const agentSources: AgentSources = { ...sharedSources, ...absentMagnus, ...absentStudio };
