// The Magnus sidebar sections, in one data file. The shell shows them as parts of one product. It lists every page the module will have, so porting a
// page never touches it: an entry appears as soon as its path is in a routes/*.ts file. Labels
// must be unique across the whole sidebar, because the console walkthrough names screenshots after
// them (navigation.test.ts enforces this). Pure data and no React, because the shell imports it.
import { hasRoute, type ConsoleRole, type MagnusCapability } from './routes';

export type MagnusNavIcon = 'Activity' | 'Alert' | 'Bell' | 'Book' | 'BookOpen' | 'Clock' | 'Compass' | 'Dashboard' | 'Database' | 'FileText' | 'Gauge' | 'HeartPulse' | 'Hexagon' | 'History' | 'Key' | 'Library' | 'Map' | 'Package' | 'Puzzle' | 'Route' | 'Scroll' | 'Server' | 'Settings' | 'Shield' | 'Siren' | 'Sliders' | 'Terminal' | 'Webhook' | 'Zap';
export interface MagnusNavItem {
  path: string;
  label: string;
  icon: MagnusNavIcon;
  roles?: readonly ConsoleRole[];
  capability?: MagnusCapability;
  /** The sidebar's name for a page that stands for several, when its own label is too narrow. */
  menu?: string;
  /** The path of the sidebar entry this page is a tab of. It has no sidebar row of its own. */
  tabOf?: string;
}
export interface MagnusNavSection {
  label: string;
  capability?: MagnusCapability;
  items: readonly MagnusNavItem[];
}
/** What the signed-in session allows. Unknown until GET /console/session answers. */
export interface MagnusNavContext {
  role?: ConsoleRole | undefined;
  hermes?: boolean | undefined;
}

export const MAGNUS_NAV: readonly MagnusNavSection[] = [
  {
    label: 'Fleet',
    items: [
      { path: '/', label: 'Fleet overview', icon: 'Dashboard' },
      { path: '/mission-control', label: 'Mission Control', icon: 'Compass', tabOf: '/' },
      { path: '/fleet-readiness', label: 'Readiness', icon: 'Gauge', tabOf: '/' },
      { path: '/fleet-timeline', label: 'Fleet timeline', icon: 'History', tabOf: '/' },
      { path: '/fleet-map', label: 'Fleet map', icon: 'Map', tabOf: '/' },
      { path: '/nodes', label: 'Nodes', icon: 'Server' },
      { path: '/application-operations', label: 'Applications', icon: 'HeartPulse' },
      { path: '/incidents', label: 'Fleet incidents', icon: 'Activity', menu: 'Problems' },
      { path: '/anomalies', label: 'Anomalies', icon: 'Siren', tabOf: '/incidents' },
      { path: '/anomalies/remediation', label: 'Remediation', icon: 'Zap', tabOf: '/incidents' },
      { path: '/notifications', label: 'Notifications', icon: 'Bell' },
    ],
  },
  {
    label: 'Agents',
    items: [
      { path: '/ardent', label: 'Ardent overview', icon: 'Hexagon', roles: ['ADMIN'], menu: 'Ardent agents' },
      { path: '/ardent/profiles', label: 'Ardent profiles', icon: 'Key', roles: ['ADMIN'], tabOf: '/ardent' },
      { path: '/ardent/installations', label: 'Ardent installations', icon: 'Server', roles: ['ADMIN'], tabOf: '/ardent' },
      { path: '/orchestra', label: 'Hermes overview', icon: 'Hexagon', menu: 'Hermes agents', capability: 'hermes' },
      { path: '/orchestra/profiles', label: 'Hermes profiles', icon: 'Key', tabOf: '/orchestra', capability: 'hermes' },
      { path: '/orchestra/installations', label: 'Hermes installations', icon: 'Server', tabOf: '/orchestra', capability: 'hermes' },
      { path: '/orchestra/skill-captures', label: 'Captured skills', icon: 'Puzzle', roles: ['ADMIN'], tabOf: '/orchestra', capability: 'hermes' },
      { path: '/hermes-drift', label: 'Drift cockpit', icon: 'Route', tabOf: '/orchestra', capability: 'hermes' },
      { path: '/codex', label: 'Codex overview', icon: 'Hexagon', roles: ['ADMIN'], menu: 'Codex agents' },
      { path: '/codex/installations', label: 'Codex installations', icon: 'Server', roles: ['ADMIN'], tabOf: '/codex' },
    ],
  },
  {
    label: 'Operations',
    items: [
      { path: '/commands', label: 'Commands', icon: 'Terminal', roles: ['ADMIN', 'OPERATOR'] },
      { path: '/governor/operations', label: 'Fleet operations', icon: 'Sliders' },
      { path: '/rollouts', label: 'Rollouts', icon: 'Package' },
      { path: '/cron', label: 'Cron jobs', icon: 'Clock', roles: ['ADMIN', 'OPERATOR'] },
      { path: '/files', label: 'Files', icon: 'FileText', roles: ['ADMIN', 'OPERATOR'] },
      { path: '/logs', label: 'Logs', icon: 'Scroll', menu: 'Logs and audit' },
      { path: '/audit', label: 'Fleet audit', icon: 'Shield', tabOf: '/logs' },
      { path: '/retention', label: 'Retention', icon: 'Database', tabOf: '/logs' },
      { path: '/api-docs', label: 'Fleet API', icon: 'BookOpen', menu: 'API and webhooks' },
      { path: '/webhooks', label: 'Webhooks', icon: 'Webhook', roles: ['ADMIN'], tabOf: '/api-docs' },
    ],
  },
  {
    label: 'Provisioning',
    items: [
      { path: '/roles', label: 'Node roles', icon: 'Key', menu: 'Roles and skills' },
      { path: '/library', label: 'Library', icon: 'Library', tabOf: '/roles' },
      { path: '/skills', label: 'Installed skills', icon: 'Puzzle', tabOf: '/roles' },
    ],
  },
];

/** Sections to show: ported pages this session may open, without empty sections. */
export function visibleMagnusNav(context: MagnusNavContext = {}, sections: readonly MagnusNavSection[] = MAGNUS_NAV): MagnusNavSection[] {
  return sections
    .filter((section) => section.capability !== 'hermes' || context.hermes === true)
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => hasRoute(item.path) && (item.capability !== 'hermes' || context.hermes === true) && (!item.roles || (context.role !== undefined && item.roles.includes(context.role)))),
    }))
    .filter((section) => section.items.length > 0);
}

/** The sidebar entry for a page: the longest path that contains it, so details light their list. */
export function activeMagnusNavPath(path: string, sections: readonly MagnusNavSection[] = MAGNUS_NAV): string | null {
  let best: string | null = null;
  for (const section of sections)
    for (const { path: candidate } of section.items)
      if ((candidate === path || (candidate !== '/' && path.startsWith(candidate + '/'))) && (best === null || candidate.length > best.length))
        best = candidate;
  return best;
}
