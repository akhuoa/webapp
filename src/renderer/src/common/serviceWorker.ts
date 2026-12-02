import * as common from './common';
import { electronApi } from './electronApi';

// Register our service worker, which makes OpenCOR's Web app installable and usable offline (see src/sw.ts).
// Note #1: we only do this for OpenCOR's Web app once built (see scripts/sw.plugin.ts), i.e. neither in development
//          mode, nor for OpenCOR, nor when OpenCOR is used as a library (in which case it is for the host application
//          to decide whether it wants a service worker), hence we are called from main.ts.
// Note #2: we register our service worker once our page has been loaded, so that it doesn't compete with OpenCOR's Web
//          app for bandwidth while it is being loaded.
// Note #3: our service worker can only cache the files that it sees being fetched, i.e. those that are fetched once it
//          controls our page. Yet, some files are fetched before then (e.g., the first time OpenCOR's Web app gets
//          loaded or when our service worker has just been updated). So, we let our service worker know about all the
//          files that we fetch, so that it can cache those that it hasn't cached yet (it ignores those that it doesn't
//          cache, e.g., version.json or a model).
// Note #4: we keep track of the files that we fetch ourselves rather than rely on performance.getEntriesByType() when a
//          (new) service worker takes control of our page, since the browser stops recording resource timing entries
//          once it has recorded 250 of them (by default), which OpenCOR's Web app may well exceed.

const sendUrls = (urls: string[]): void => {
  const httpUrls = urls.filter((url: string) => url.startsWith('http'));

  if (httpUrls.length > 0) {
    navigator.serviceWorker.controller?.postMessage({ type: 'cache-urls', urls: httpUrls });
  }
};

export const registerServiceWorker = (): void => {
  if (!__OPENCOR_SERVICE_WORKER__ || electronApi || !('serviceWorker' in navigator)) {
    return;
  }

  // Let our service worker know about the files that we fetch from now on and, whenever a (new) service worker takes
  // control of our page, about all the files that we have fetched so far.

  const fetchedUrls = new Set<string>();

  new PerformanceObserver((list: PerformanceObserverEntryList) => {
    const urls = list.getEntries().map((entry: PerformanceEntry) => entry.name);

    for (const url of urls) {
      fetchedUrls.add(url);
    }

    sendUrls(urls);
  }).observe({ type: 'resource', buffered: true });

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    sendUrls([...fetchedUrls]);
  });

  // Register our service worker.

  const register = (): void => {
    navigator.serviceWorker.register('./sw.js').catch((error: unknown) => {
      console.warn('OpenCOR: failed to register our service worker:', common.formatError(error));
    });
  };

  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
};
