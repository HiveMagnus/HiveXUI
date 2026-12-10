import { useEffect } from 'react';
import { BRAND } from '@edition/brand';

/** The tab and history title for a page (WCAG 2.4.2); without a page, the edition's own name. */
export const documentTitle = (page?: string): string => (page ? `${page} · ${BRAND.name}` : BRAND.home);

/** Sets the tab title while the calling screen is shown. */
export function useDocumentTitle(page: string | undefined): void {
  useEffect(() => {
    document.title = documentTitle(page);
  }, [page]);
}
