// The one table of every screen this build of HiveXUI shows. The sidebar, the command palette, the
// breadcrumb, page titles, deep links and the page renderer are all derived from it. The entries
// are in src/editions: one file per product (sections/), put together per edition, and `@edition`
// is the edition being built (HIVEXUI_EDITION; `suite` by default). Adding a screen means adding
// one entry to its product's section. Every component is a dynamic import, so this file adds no
// page code to the main chunk and tests can import it without loading any page.
import { ROUTES as EDITION_ROUTES } from '@edition/routes';
import type { ROUTES as SUITE_ROUTES } from '../editions/suite/routes';
import type { AGENT_PAGES, CINDERTRACE_PAGES, STUDIO_PAGES } from './route-pages';
import { fill, joinPath, routeAddress, withQuery, type LinkParams, type ScreenRoute, type SubRoute } from './route-table';

export * from './route-table';
export { AGENT_PAGES, AGENT_SOURCES, CINDERTRACE_PAGES, SECURITY_PREFIX, STUDIO_PAGES } from './route-pages';

/**
 * This edition's screens. The types are the suite's, which has every screen: a narrower edition
 * lacks some of them at run time, so look a route up with `routeFor` and expect undefined.
 */
export const ROUTES: typeof SUITE_ROUTES = EDITION_ROUTES;

export type ViewKey = (typeof SUITE_ROUTES)[number]['id'];
export type IamViewKey = Extract<ViewKey, `iam-${string}`>;

const BY_ID = new Map<string, ScreenRoute>(ROUTES.map((route) => [route.id, route]));
/** The route for a view key; undefined for anything else, `constructor` included. */
export const routeFor = (view: string): ScreenRoute | undefined => BY_ID.get(view);

/** Screens of each product that `linkTo` can address. */
export interface LinkScreens {
  hive: Exclude<Extract<(typeof SUITE_ROUTES)[number], { product: 'hive' }>['id'], 'agents'>;
  oathweave: Extract<(typeof SUITE_ROUTES)[number], { product: 'oathweave' }>['id'];
  emberpath: Extract<(typeof SUITE_ROUTES)[number], { product: 'emberpath' }>['id'];
  hivemem: Extract<(typeof SUITE_ROUTES)[number], { product: 'hivemem' }>['id'];
  hiveskills: 'skills' | 'skills-signatures';
  embermend: 'embermend';
  chattermost: 'chat';
  cindertrace: (typeof CINDERTRACE_PAGES)[number]['id'];
  ardentstudio: (typeof STUDIO_PAGES)[number]['id'];
  /** Agent 360, which belongs to no one product. */
  agents: (typeof AGENT_PAGES)[number]['id'];
  /** A Magnus page's console path, with `:name` parameters: '/nodes/:nodeId'. */
  magnus: string;
}

/**
 * The address of a screen of any product, for links between products. Path parameters fill
 * `:name` segments; the rest become the query. Throws for a screen the table does not know.
 *
 *   linkTo('emberpath', 'providers')                   -> '/?page=providers'
 *   linkTo('cindertrace', 'case', { caseId: 'c1' })    -> '/security-fusion/cases/c1'
 *   linkTo('magnus', '/nodes/:nodeId', { nodeId: 'n' }) -> '/fleet/nodes/n'
 *   linkTo('agents', 'agent', { agentRef: 'n~p' })      -> '/agents/n~p'
 *
 * Also throws for a product this edition has no screens for. So `linkTo` is for a product's own
 * pages, and for the screens every edition has (the overview, setup, Agent 360). A link to another
 * product is `crossLink`, which a narrower edition answers with null.
 */
export function linkTo<P extends keyof LinkScreens>(product: P, screen: LinkScreens[P], params: LinkParams = {}): string {
  if (product === 'magnus') {
    const magnus = routeFor('magnus');
    if (!magnus?.knows?.(screen.replace(/:[^/]+/g, 'x'))) throw new Error(`Unknown Magnus page: ${screen}`);
    const { path, rest } = fill(screen, params);
    return withQuery(routeAddress(magnus, path || '/'), rest);
  }
  const owner = ROUTES.find((route) => ('linkKey' in route ? route.linkKey : route.product) === product && 'subroutes' in route);
  if (owner && 'subroutes' in owner) {
    const page = (owner.subroutes as readonly SubRoute[]).find((entry) => entry.id === screen);
    if (!page) throw new Error(`Unknown ${product} screen: ${screen}`);
    const { path, rest } = fill(page.path, params);
    return withQuery(joinPath(owner.prefix.path, path), rest);
  }
  const route = routeFor(screen);
  if (!route || route.linkKey !== undefined || route.product !== product) throw new Error(`Unknown ${product} screen: ${screen}`);
  if (route.prefix) return withQuery(route.prefix.path, Object.entries(params).map(([name, value]) => [name, String(value)]));
  return withQuery('/', [['page', route.id], ...Object.entries(params).map(([name, value]): [string, string] => [name, String(value)])]);
}

/** Whether this edition has any screen of a product that `linkTo` can address. */
export const editionLinks = (product: keyof LinkScreens): boolean =>
  ROUTES.some((route: ScreenRoute) => (route.linkKey ?? route.product) === product);

/**
 * `linkTo` for a link from one product's page to another product: the address, or null when this
 * edition has no screens for that product (Emberpath in the Ops edition, Magnus in the Agents
 * edition). Render nothing, or the plain text, for null. A screen the product does not have still
 * throws, as in `linkTo`: that is a mistake in the code, in every edition.
 */
export function crossLink<P extends keyof LinkScreens>(product: P, screen: LinkScreens[P], params: LinkParams = {}): string | null {
  return editionLinks(product) ? linkTo(product, screen, params) : null;
}
