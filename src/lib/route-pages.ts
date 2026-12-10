// The page lists of the products that own a path prefix. Pure data: the product modules, the local
// shell and the route entries (src/editions/sections) all read them, whichever edition is built.
import type { Product } from './transport';
import type { SubRoute } from './route-table';

/** Cindertrace's pages. Their addresses are under /security-fusion. */
export const CINDERTRACE_PAGES = [
  { id: 'overview', path: '', title: 'Cindertrace', nav: { label: 'Security overview', icon: 'ScanSearch' }, load: () => import('../modules/security/pages/page') },
  { id: 'cases', path: 'cases', title: 'Cases', nav: { label: 'Cases', icon: 'ScanSearch' }, load: () => import('../modules/security/pages/cases/page') },
  { id: 'case', path: 'cases/:caseId', title: 'Detail', parent: 'cases', load: () => import('../modules/security/pages/cases/[caseId]/page') },
  { id: 'events', path: 'events', title: 'Events', nav: { label: 'Events', icon: 'Activity' }, load: () => import('../modules/security/pages/events/page') },
  { id: 'entities', path: 'entities', title: 'Entities', nav: { label: 'Entities', icon: 'Key' }, load: () => import('../modules/security/pages/entities/page') },
  { id: 'sources', path: 'sources', title: 'Sources', nav: { label: 'Sources', icon: 'Server' }, load: () => import('../modules/security/pages/sources/page') },
  { id: 'evidence', path: 'evidence', title: 'Evidence', nav: { label: 'Evidence', icon: 'FileText' }, load: () => import('../modules/security/pages/evidence/page') },
  { id: 'policies', path: 'policies', title: 'Policies', nav: { label: 'Policies', icon: 'Scroll' }, load: () => import('../modules/security/pages/policies/page') },
  { id: 'audit', path: 'audit', title: 'Security audit', nav: { label: 'Security audit', icon: 'Shield' }, load: () => import('../modules/security/pages/audit/page') },
  { id: 'lab', path: 'lab', title: 'Lab', parent: 'overview', load: () => import('../modules/security/pages/lab/page') },
] as const satisfies readonly SubRoute[];
export const SECURITY_PREFIX = '/security-fusion';

/** Ardent Project Studio's entry points. Studio routes everything under /studio itself. */
export const STUDIO_PAGES = [
  { id: 'projects', path: '', title: 'Projects', nav: { label: 'Projects', icon: 'Workflow' } },
  { id: 'gallery', path: 'gallery', title: 'Gallery', nav: { label: 'Gallery', icon: 'Library' } },
  // A project, which opens its last area. Reached from search and other products' links.
  { id: 'project', path: 'p/:projectId', title: 'Project', parent: 'projects' },
] as const satisfies readonly SubRoute[];

/** Agent 360: one agent across every product. Its pages are records only, reached from other pages. */
export const AGENT_PAGES = [
  { id: 'agent', path: ':agentRef', title: 'Agent 360' },
] as const satisfies readonly SubRoute[];
/** Every product the page reads. It opens when any of them is installed; each tab says what it lacks. */
export const AGENT_SOURCES = ['magnus', 'hivemem', 'ardentstudio', 'cindertrace', 'emberpath', 'hiveskills'] as const satisfies readonly Product[];
