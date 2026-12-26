import type { ReactNode } from 'react';

/** How a page gets to another page of the atlas: the address a link carries,
 *  and the in-app navigation a plain click takes instead of a page load. */
export interface AtlasNav {
  /** The address of a trip's page, or of one of its views (`tripPath`); an
   *  empty slug is the atlas home. */
  href: (slug: string) => string;
  go: (slug: string) => void;
}

interface AtlasLinkProps {
  nav: AtlasNav;
  /** A trip id, or empty for the atlas home. */
  slug: string;
  className?: string;
  /** The page the link names is the one open. */
  current?: boolean;
  /** A name for a link whose text does not say where it goes. */
  label?: string;
  children: ReactNode;
}

/** A link inside the atlas. A real address, so it opens in a new tab like any
 *  link, and a plain click swaps the page without loading it again. */
export function AtlasLink({ nav, slug, className, current = false, label, children }: AtlasLinkProps) {
  return (
    <a
      className={className}
      href={nav.href(slug)}
      aria-current={current ? 'page' : undefined}
      aria-label={label}
      onClick={(event) => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        nav.go(slug);
      }}
    >
      {children}
    </a>
  );
}
