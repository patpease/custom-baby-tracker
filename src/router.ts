import { useEffect, useState } from 'preact/hooks';

// Hash routing: a home-screen app always launches at start_url, and hashes
// never hit the server, so there is no Pages routing to configure.
export const TABS = ['today', 'reports', 'baby', 'settings'] as const;
export type Tab = (typeof TABS)[number];
export type Route = { name: Tab } | { name: 'gallery' } | { name: 'siri' };

export function parse(hash: string): Route {
  // A query after the path (e.g. #/reports?recap=1 from a push) doesn't change the page.
  const [, a, b] = hash.replace(/^#/, '').split('?')[0].split('/');
  if (a === 'settings' && b === 'art') return { name: 'gallery' };
  if (a === 'settings' && b === 'siri') return { name: 'siri' };
  return (TABS as readonly string[]).includes(a ?? '') ? { name: a as Tab } : { name: 'today' };
}

export function href(r: Route): string {
  if (r.name === 'gallery') return '#/settings/art';
  if (r.name === 'siri') return '#/settings/siri';
  return r.name === 'today' ? '#/' : `#/${r.name}`;
}

export const go = (r: Route) => {
  location.hash = href(r);
};

/** Which tab a route belongs to, for the tab bar highlight. */
export const tabOf = (r: Route): Tab => (r.name === 'gallery' || r.name === 'siri' ? 'settings' : r.name);

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parse(location.hash));
  useEffect(() => {
    const onHash = () => {
      setRoute(parse(location.hash));
      scrollToTop();
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);
  return route;
}

/** The page scrolls inside #scroller (see App), not the window. */
export function scrollToTop() {
  document.getElementById('scroller')?.scrollTo(0, 0);
}
