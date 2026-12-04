import type { AnyRouter } from '@tanstack/react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initMatomo, trackRouteChanges } from '@/services/analytics/matomo';

const getMatomoScripts = () =>
  Array.from(document.head.querySelectorAll('script')).filter((script) =>
    script.src.endsWith('matomo.js'),
  );

afterEach(() => {
  delete window._paq;
  getMatomoScripts().forEach((script) => script.remove());
  vi.unstubAllEnvs();
});

describe('initMatomo', () => {
  it('does nothing when the matomo url is missing', () => {
    vi.stubEnv('VITE_MATOMO_URL', '');
    vi.stubEnv('VITE_MATOMO_SITE_ID', '5');

    initMatomo();

    expect(window._paq).toBeUndefined();
    expect(getMatomoScripts()).toHaveLength(0);
  });

  it('does nothing when the site id is missing', () => {
    vi.stubEnv('VITE_MATOMO_URL', 'https://matomo.example.com/');
    vi.stubEnv('VITE_MATOMO_SITE_ID', '');

    initMatomo();

    expect(window._paq).toBeUndefined();
    expect(getMatomoScripts()).toHaveLength(0);
  });

  it('configures the tracker and loads matomo.js', () => {
    vi.stubEnv('VITE_MATOMO_URL', 'https://matomo.example.com/');
    vi.stubEnv('VITE_MATOMO_SITE_ID', '5');

    initMatomo();

    expect(window._paq).toEqual([
      ['enableLinkTracking'],
      ['setTrackerUrl', 'https://matomo.example.com/matomo.php'],
      ['setSiteId', '5'],
    ]);
    const scripts = getMatomoScripts();
    expect(scripts).toHaveLength(1);
    expect(scripts[0].src).toBe('https://matomo.example.com/matomo.js');
    expect(scripts[0].async).toBe(true);
  });

  it('adds the trailing slash when the url has none', () => {
    vi.stubEnv('VITE_MATOMO_URL', 'https://matomo.example.com');
    vi.stubEnv('VITE_MATOMO_SITE_ID', '5');

    initMatomo();

    expect(window._paq).toContainEqual([
      'setTrackerUrl',
      'https://matomo.example.com/matomo.php',
    ]);
    expect(getMatomoScripts()[0].src).toBe(
      'https://matomo.example.com/matomo.js',
    );
  });

  it('keeps commands queued before it ran', () => {
    vi.stubEnv('VITE_MATOMO_URL', 'https://matomo.example.com/');
    vi.stubEnv('VITE_MATOMO_SITE_ID', '5');
    window._paq = [['trackPageView']];

    initMatomo();

    expect(window._paq[0]).toEqual(['trackPageView']);
    expect(window._paq).toHaveLength(4);
  });
});

describe('trackRouteChanges', () => {
  type ResolvedHandler = (event: { toLocation: { href: string } }) => void;
  let resolve: ResolvedHandler;
  let router: AnyRouter;
  const unsubscribe = vi.fn();

  const origin = window.location.origin;

  beforeEach(() => {
    router = {
      subscribe: vi.fn((_event: string, handler: ResolvedHandler) => {
        resolve = handler;
        return unsubscribe;
      }),
    } as unknown as AnyRouter;
    document.title = 'RecSpace - Sites and Trails BC';
  });

  it('subscribes to resolved navigations and returns the unsubscribe', () => {
    const result = trackRouteChanges(router);

    expect(router.subscribe).toHaveBeenCalledWith(
      'onResolved',
      expect.any(Function),
    );
    expect(result).toBe(unsubscribe);
  });

  it('tracks a page view with the full url on each navigation', () => {
    window._paq = [];
    trackRouteChanges(router);

    resolve({ toLocation: { href: '/?q=cabin' } });
    resolve({ toLocation: { href: '/rec-resource/REC1234/overview' } });

    expect(window._paq).toEqual([
      ['setReferrerUrl', document.referrer],
      ['setCustomUrl', `${origin}/?q=cabin`],
      ['setDocumentTitle', 'RecSpace - Sites and Trails BC'],
      ['trackPageView'],
      ['setReferrerUrl', `${origin}/?q=cabin`],
      ['setCustomUrl', `${origin}/rec-resource/REC1234/overview`],
      ['setDocumentTitle', 'RecSpace - Sites and Trails BC'],
      ['trackPageView'],
    ]);
  });

  it('skips a navigation to the same url', () => {
    window._paq = [];
    trackRouteChanges(router);

    resolve({ toLocation: { href: '/exports' } });
    resolve({ toLocation: { href: '/exports' } });

    expect(
      window._paq.filter((command) => command[0] === 'trackPageView'),
    ).toHaveLength(1);
  });

  it('does nothing when matomo is not loaded', () => {
    trackRouteChanges(router);

    expect(() => resolve({ toLocation: { href: '/exports' } })).not.toThrow();
    expect(window._paq).toBeUndefined();
  });

  it('tracks the url once matomo is loaded after a skipped navigation', () => {
    trackRouteChanges(router);
    resolve({ toLocation: { href: '/exports' } });

    window._paq = [];
    resolve({ toLocation: { href: '/exports' } });

    expect(window._paq).toContainEqual(['setCustomUrl', `${origin}/exports`]);
  });
});
