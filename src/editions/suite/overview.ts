import { RecentWork as StudioRecentWork } from '../../modules/suite/recent-work';
import type { EditionOverview, RecentWorkPanel } from '../contract';

export const RecentWork: RecentWorkPanel = StudioRecentWork;
export const OVERVIEW: EditionOverview = {
  title: 'Installation overview',
  description: 'Independent products connected through your Oathweave identity.',
  hero: true,
  intents: true,
  Lead: null,
};
