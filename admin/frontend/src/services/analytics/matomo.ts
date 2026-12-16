import type { AnyRouter } from '@tanstack/react-router';

// Loads the Matomo tracker. Skipped when the url or site id is missing (local dev, e2e).
export const initMatomo = () => {
  const url = import.meta.env.VITE_MATOMO_URL;
  const siteId = import.meta.env.VITE_MATOMO_SITE_ID;
  if (!url || !siteId) return;

  const baseUrl = url.endsWith('/') ? url : `${url}/`;
  const paq = (window._paq = window._paq || []);
  paq.push(['enableLinkTracking']);
  paq.push(['setTrackerUrl', `${baseUrl}matomo.php`]);
  paq.push(['setSiteId', siteId]);

  const script = document.createElement('script');
  script.async = true;
  script.src = `${baseUrl}matomo.js`;
  document.head.appendChild(script);
};

// Page view on every url change, first load included. Search filters live in
// the query string, so filter changes show up as page views too.
export const trackRouteChanges = (router: AnyRouter) => {
  let previousUrl = document.referrer;

  return router.subscribe('onResolved', ({ toLocation }) => {
    const paq = window._paq;
    if (!paq) return;

    const url = `${window.location.origin}${toLocation.href}`;
    if (url === previousUrl) return;

    paq.push(['setReferrerUrl', previousUrl]);
    paq.push(['setCustomUrl', url]);
    paq.push(['setDocumentTitle', document.title]);
    paq.push(['trackPageView']);
    previousUrl = url;
  });
};
