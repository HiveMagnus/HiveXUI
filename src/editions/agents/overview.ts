import { OnThisServer } from '../../modules/suite/on-this-server';
import type { EditionOverview, RecentWorkPanel } from '../contract';

export const RecentWork: RecentWorkPanel = null;
export const OVERVIEW: EditionOverview = {
  title: 'Agent server',
  description: 'Models, memory, skills and chat on this server. The fleet, Studio and accounts are on the Ops server.',
  hero: false,
  intents: false,
  Lead: OnThisServer,
};
