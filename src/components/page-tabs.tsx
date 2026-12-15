import { viewAddress, type NavItem } from '../lib/navigation';
import { RouteLink } from './route-link';

/** The pages that share one sidebar row, as links above the page. */
export function PageTabs({ pages, current }: { pages: readonly NavItem[]; current: string | undefined }) {
  if (!pages.length) return null;
  return (
    <nav className="tabs page-tabs" aria-label="Related pages">
      {pages.map((page) => (
        <RouteLink key={page.path} className={page.path === current ? 'tab tab--active' : 'tab'} href={viewAddress(page.key, page.path)} aria-current={page.path === current ? 'page' : undefined}>{page.label}</RouteLink>
      ))}
    </nav>
  );
}
