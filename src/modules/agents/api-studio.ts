// Agent 360's read from Ardent Project Studio. Only an edition with Studio imports this file
// (src/editions).
import { listProjectsResponseSchema } from '@contracts/ardentstudio.generated';
import { studio } from '../studio/api/client';
import { supports, unlessRefused, type AgentSources, type Filtered, type ProjectSummary } from './api';

async function projects(agentRef: string, signal: AbortSignal): Promise<Filtered<ProjectSummary[]>> {
  const list = (value: string) => studio.get('/projects', listProjectsResponseSchema, { query: { status: 'all', agentRef: value }, signal });
  const answer = await unlessRefused(() => list(agentRef));
  if (!answer.supported) return answer;
  // Studio 0.3.0 refuses a malformed agentRef; an older Studio ignores it and lists every project.
  if (!(await supports('ardentstudio', () => list('not-an-agent-ref')))) return { supported: false };
  return { supported: true, data: answer.data.projects };
}

export const studioSources = { projects } satisfies Pick<AgentSources, 'projects'>;
