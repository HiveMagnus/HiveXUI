// The shared half of the route table: what a screen entry is, and how addresses are matched and
// built. It names no product page, so every edition (src/editions) and every test can import it
// without loading one. The entries themselves are in src/editions/sections, one file per product.
import { lazy, type ComponentType } from 'react';
import type { AdminUser } from './types';
import type { Product } from './transport';
import type { MagnusNavContext, MagnusNavIcon } from '../modules/magnus/nav';

export type NavIcon = MagnusNavIcon | 'Brain' | 'Messages' | 'Radar' | 'ScanSearch' | 'Workflow';

/** What a page's own API calls need. A route with neither list belongs to HiveXUI itself. */
export interface ProductGate {
  /** Every one of these must be installed. */
  all?: readonly Product[];
  /** At least one of these must be installed. */
  any?: readonly Product[];
}
export type ProductCheck = (product: Product) => boolean;

/** What every screen is given. A screen takes the props it needs and ignores the rest. */
export interface ScreenProps {
  /** The route id, so one component can serve several related routes and keep its state. */
  view: string;
  currentUser: AdminUser | null;
  onNavigate: (view: string, path?: string) => void;
  onAuthExpired: () => void;
}
export type Screen = ComponentType<ScreenProps>;
/** A page in its own chunk. The picker names the export; `default` for a module. */
export const screen = <M>(load: () => Promise<M>, pick: (module: M) => Screen): Screen =>
  lazy(() => load().then((module) => ({ default: pick(module) })));

/** One sidebar and palette entry. `path` is in the route's own address space (see `ScreenRoute.path`). */
export interface NavEntry {
  label: string;
  icon: NavIcon;
  path?: string;
  /** The sidebar's name for an entry that stands for several pages. */
  menu?: string;
  /** The path of the entry this page is a tab of. The palette lists it; the sidebar does not. */
  tabOf?: string;
  /** A sub-heading inside the product, for products with several sections. */
  section?: string;
}

/**
 * A page inside a product that owns a path prefix. `path` is relative to the prefix, with `:name`
 * for a parameter: '' is the product's home, 'cases/:caseId' a record.
 */
export interface SubRoute {
  id: string;
  path: string;
  title: string;
  /** Shown in the sidebar and the palette. Records and pages reached from other pages have none. */
  nav?: { label: string; icon: NavIcon };
  /** The page the breadcrumb shows above this one. */
  parent?: string;
  load?: () => Promise<{ default: ComponentType<SubRouteProps> }>;
}
export interface SubRouteProps {
  params: Readonly<Record<string, string>>;
  search: URLSearchParams;
}

export interface ScreenRoute {
  /** The view key, and the `?page=` value for a page without a prefix. */
  id: string;
  /** The product whose API the screen calls, or `hive` for HiveXUI itself. Used by `linkTo`. */
  product: Product | 'hive';
  /** The `linkTo` key of a page that joins several products, in place of `product`. */
  linkKey?: string;
  /** The top-bar title. */
  title: string;
  /** The sidebar heading the entry sits under. */
  group: string;
  icon: NavIcon;
  gate?: ProductGate;
  /** Sidebar entries. Absent: one entry named after the title. */
  nav?: readonly NavEntry[];
  /** Entries that depend on the Magnus session, replacing `nav`. */
  navFor?: (context: MagnusNavContext | undefined) => readonly NavEntry[];
  /**
   * The browser path the product owns. Without one, the screen lives at `/?page=<id>`.
   * `ownsQuery`: everything under the prefix is the product's, `?page=` included.
   */
  prefix?: { path: string; ownsQuery: boolean };
  /** Studio replaces the shell instead of rendering inside it. */
  fullscreen?: boolean;
  /** The old `?page=<id>` form moves to the prefix. */
  pageMovesToPrefix?: boolean;
  /** Pages of a prefixed product, when the table knows them. Magnus keeps its own table. */
  subroutes?: readonly SubRoute[];
  /** The route-relative path for a browser path: what nav entries and subroutes are written in. */
  path?: (pathname: string) => string;
  /** The browser address for a route-relative path. */
  address?: (path: string) => string;
  /** The top-bar title for a route-relative path, when a page knows better than the sidebar. */
  pageTitle?: (path: string) => string | undefined;
  /**
   * Whether a route-relative path is one of the product's pages, for a product that keeps its own
   * page table (Magnus). `linkTo` and links that come from data ask it.
   */
  knows?: (path: string) => boolean;
  /** Opens a fullscreen product over the shell at one of its addresses, or at its home. */
  open?: (address?: string) => void;
  /** Shows the shell's Refresh: the page reads the shared store and has no refresh of its own. */
  shellRefresh?: boolean;
  /** Shows the shell's sync status: the page's content comes from the shared store. */
  shellStatus?: boolean;
  /** The product access check the shell runs before rendering. */
  access?: { product: 'emberpath'; permission: string } | { product: 'oathweave' };
  component: Screen;
  /** Status text while the page's chunk loads. */
  loading?: string;
}

export const prefixed = (prefix: string, pages: readonly SubRoute[]): NavEntry[] =>
  pages.flatMap((page) => (page.nav ? [{ ...page.nav, path: joinPath(prefix, page.path) }] : []));

export function gateOpen(gate: ProductGate | undefined, installed: ProductCheck): boolean {
  return (gate?.all ?? []).every(installed) && (!gate?.any || gate.any.some(installed));
}

export const underPrefix = (pathname: string, prefix: string): boolean => pathname === prefix || pathname.startsWith(prefix + '/');
/** The route-relative path of a browser path. */
export const routePath = (route: ScreenRoute, pathname: string): string => (route.path ? route.path(pathname) : pathname);
/** The browser address of a route-relative path. */
export const routeAddress = (route: ScreenRoute, path?: string): string => {
  if (path === undefined) return route.prefix ? route.prefix.path : `/?page=${route.id}`;
  return route.address ? route.address(path) : path;
};

export function joinPath(prefix: string, path: string): string {
  return path ? `${prefix}/${path}` : prefix;
}
function matchPattern(pattern: string, segments: readonly string[]): Record<string, string> | null {
  const parts = pattern.split('/').filter(Boolean);
  if (parts.length !== segments.length) return null;
  const params: Record<string, string> = {};
  for (const [index, part] of parts.entries()) {
    const segment = segments[index]!;
    if (part.startsWith(':')) {
      try {
        params[part.slice(1)] = decodeURIComponent(segment);
      } catch {
        return null;
      }
    } else if (part !== segment) return null;
  }
  return params;
}
/** The page of a prefixed product at a browser path. Literal paths win over parameters. */
export function matchSubroute<P extends SubRoute>(prefix: string, pages: readonly P[], pathname: string): { page: P; params: Record<string, string> } | null {
  if (!underPrefix(pathname, prefix)) return null;
  const segments = pathname.slice(prefix.length).split('/').filter(Boolean);
  const ordered = [...pages.filter((page) => !page.path.includes(':')), ...pages.filter((page) => page.path.includes(':'))];
  for (const page of ordered) {
    const params = matchPattern(page.path, segments);
    if (params) return { page, params };
  }
  return null;
}

export type LinkParams = Readonly<Record<string, string | number>>;

export function fill(pattern: string, params: LinkParams): { path: string; rest: [string, string][] } {
  const used = new Set<string>();
  const path = pattern
    .split('/')
    .map((part) => {
      if (!part.startsWith(':')) return part;
      const name = part.slice(1);
      const value = params[name];
      if (value === undefined || value === '') throw new Error(`Missing link parameter: ${name}`);
      used.add(name);
      return encodeURIComponent(String(value));
    })
    .join('/');
  return { path, rest: Object.entries(params).filter(([name]) => !used.has(name)).map(([name, value]) => [name, String(value)]) };
}
export const withQuery = (path: string, query: ReadonlyArray<[string, string]>): string =>
  query.length ? `${path}?${new URLSearchParams(query as [string, string][]).toString()}` : path;

/** Follows an address inside HiveXUI without reloading: the shell and modules listen for popstate. */
export function navigateTo(href: string, mode: 'push' | 'replace' = 'push'): void {
  if (!href.startsWith('/') || href.startsWith('//') || /[\\\s\u0000-\u001f]/.test(href)) throw new Error('Not an address inside HiveXUI');
  if (mode === 'push') history.pushState(null, '', href);
  else history.replaceState(null, '', href);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
