import { AgentServersSummary } from '../../modules/agent-servers/summary';
import { RecentWork as StudioRecentWork } from '../../modules/suite/recent-work';
import type { EditionOverview, RecentWorkPanel } from '../contract';

export const RecentWork: RecentWorkPanel = StudioRecentWork;
export const OVERVIEW: EditionOverview = {
  title: 'Ops server',
  description: 'The fleet, identity and security of this installation, and the Agent servers joined to it.',
  hero: false,
  intents: true,
  Lead: AgentServersSummary,
};
