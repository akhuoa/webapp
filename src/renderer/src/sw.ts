// OpenCOR's service worker, which makes OpenCOR's Web app installable and usable offline.
// Note #1: this file is not part of our bundle. It gets compiled to sw.js when building OpenCOR's Web app (see
//          scripts/sw.plugin.ts), which also replaces our placeholders (i.e. __SW_..._) with their value for that
//          build. It is registered by OpenCOR's Web app (see src/common/serviceWorker.ts).
// Note #2: our caching strategy is as follows:
//           - index.html: network first, so that we always get the latest version of OpenCOR's Web app when online (and
//             so that our own update mechanism keeps working, see src/common/version.ts), falling back on our cached
//             copy when offline;
//           - our hashed assets: precached when installing our service worker and served from our cache since they
//             never change (see vite.config.ts); and
//           - our versioned external files (i.e. libOpenCOR's glue and WASM, our CellDL runtime, and our external
//             dependencies from jsDelivr): cached the first time they are fetched and then served from our cache since
//             a given URL always refers to the same contents.
//          Everything else (e.g., version.json, models, GitHub, Firebase) is left alone and goes to the network.
// Note #3: OpenCOR's Web app may be served from different scopes of the same origin (e.g., https://opencor.ws/app/ and
//          https://opencor.ws/appdev/), all of which share the same Cache Storage. So, the names of our caches include
//          our scope, so that a service worker never touches the caches of another one.
// Note #4: TypeScript's DOM library doesn't include the service worker types, and its WebWorker library cannot be used
//          alongside it, hence our minimal declarations below.

interface ExtendableEvent extends Event {
  waitUntil(promise: Promise<unknown>): void;
}

interface FetchEvent extends ExtendableEvent {
  readonly request: Request;
  respondWith(response: Response | Promise<Response>): void;
}

interface ExtendableMessageEvent extends ExtendableEvent {
  readonly data: unknown;
}

interface ServiceWorkerGlobalScope {
  readonly clients: {
    claim(): Promise<void>;
    matchAll(options?: { includeUncontrolled?: boolean; type?: 'all' | 'window' }): Promise<{ readonly id: string }[]>;
  };
  readonly registration: ServiceWorkerRegistration;
  addEventListener(type: 'activate' | 'install', listener: (event: ExtendableEvent) => void): void;
  addEventListener(type: 'fetch', listener: (event: FetchEvent) => void): void;
  addEventListener(type: 'message', listener: (event: ExtendableMessageEvent) => void): void;
  skipWaiting(): Promise<void>;
}

// Our placeholders.

declare const __SW_APP_CACHE_ID__: string; // Changes whenever our assets or index.html change.
declare const __SW_APP_FILES__: string[]; // Our hashed assets, relative to our scope.
declare const __SW_RUNTIME_CACHE_ID__: string; // Changes whenever our versioned external files change.

const sw = self as unknown as ServiceWorkerGlobalScope;

// Our scope and caches.

const scopeUrl = sw.registration.scope;
const scope = new URL(scopeUrl);
const CACHE_PREFIX = `opencor|${scopeUrl}|`;
const APP_CACHE = `${CACHE_PREFIX}app|${__SW_APP_CACHE_ID__}`;
const RUNTIME_CACHE = `${CACHE_PREFIX}runtime|${__SW_RUNTIME_CACHE_ID__}`;
const STATE_CACHE = `${CACHE_PREFIX}state`;
const STALE_CLIENTS_KEY = new URL('__opencor-sw-stale-clients__', scopeUrl).href;

// Return the names of the caches of our previous versions, if any.

const oldCacheNames = async (): Promise<string[]> => {
  return (await caches.keys()).filter(
    (cacheName: string) =>
      cacheName.startsWith(CACHE_PREFIX) &&
      cacheName !== APP_CACHE &&
      cacheName !== RUNTIME_CACHE &&
      cacheName !== STATE_CACHE
  );
};

// Determine the cache, if any, in which the file at the given URL should be cached.
// Note: our hashed assets are matched in the same way as in public/.htaccess and scripts/prune.web.ts.

const HASHED_ASSET_REGEX = /^\w[\w.-]*-[\w-]{8}\.\w+$/;
const JSDELIVR_HOSTS = new Set(['cdn.jsdelivr.net', 'fastly.jsdelivr.net', 'gcore.jsdelivr.net']);
const JSDELIVR_VERSIONED_PATH_REGEX = /^\/npm\/(@[^/]+\/)?[^/@]+@\d/;

const cacheNameFor = (url: URL): string | null => {
  if (url.origin === scope.origin && url.pathname.startsWith(scope.pathname)) {
    const relativePath = url.pathname.slice(scope.pathname.length);

    if (relativePath.startsWith('assets/') && HASHED_ASSET_REGEX.test(relativePath.slice('assets/'.length))) {
      return APP_CACHE;
    }

    if (relativePath.startsWith('celldl/')) {
      return RUNTIME_CACHE;
    }
  }

  // Note: OpenCOR's Web app falls back on our CellDL runtime from https://opencor.ws/app/ if it isn't served from our
  //       scope (see src/common/celldlRuntime.ts), e.g., when our scope is https://opencor.ws/appdev/.

  if (url.origin === 'https://opencor.ws' && url.pathname.startsWith('/app/celldl/')) {
    return RUNTIME_CACHE;
  }

  if (
    (url.origin === scope.origin || url.origin === 'https://opencor.ws') &&
    url.pathname.includes('/libopencor/downloads/wasm/')
  ) {
    return RUNTIME_CACHE;
  }

  if (JSDELIVR_HOSTS.has(url.host) && JSDELIVR_VERSIONED_PATH_REGEX.test(url.pathname)) {
    return RUNTIME_CACHE;
  }

  return null;
};

// Return whether the given response can be cached, i.e. whether it is a complete and non-opaque one.

const isCacheable = (response: Response): boolean => {
  return response.status === 200 && (response.type === 'basic' || response.type === 'cors');
};

// Return our cached copy, if any, of the file at the given URL.
// Note #1: we ignore the Vary header since a given URL always refers to the same contents.
// Note #2: we also look in the caches of our previous versions since a page that runs a previous version of OpenCOR's
//          Web app may still need their files (see our activate handler below). If we find the file there, then we copy
//          it to the given cache, so that we keep it once those caches get deleted.

const cachedFile = async (url: string, cacheName: string): Promise<Response | undefined> => {
  for (const currentCacheName of [APP_CACHE, RUNTIME_CACHE]) {
    const response = await (await caches.open(currentCacheName)).match(url, { ignoreVary: true });

    if (response) {
      return response;
    }
  }

  for (const oldCacheName of await oldCacheNames()) {
    const response = await (await caches.open(oldCacheName)).match(url, { ignoreVary: true });

    if (response) {
      await (await caches.open(cacheName)).put(url, response.clone());

      return response;
    }
  }

  return undefined;
};

// Return whether the given index.html belongs to the same build as us, i.e. whether all the hashed assets that it
// references are amongst those that we precache.
// Note: this prevents us from caching an index.html that we cannot serve offline, i.e. one that references hashed assets
//       that we might not have cached. This may happen if a new version of OpenCOR's Web app has been deployed but its
//       service worker has not been installed yet (e.g., it failed to install or sw.js has not been uploaded yet, see
//       scripts/sw.plugin.ts). Our previous copy of index.html (if any) then remains in use when offline.

const APP_FILES = new Set(__SW_APP_FILES__);
const ASSET_REFERENCE_REGEX = /assets\/([\w.-]+)/g;

const isOwnIndexHtml = async (response: Response): Promise<boolean> => {
  const hashedAssets = [...(await response.text()).matchAll(ASSET_REFERENCE_REGEX)]
    .map((match: RegExpMatchArray) => match[1] ?? '')
    .filter((fileName: string) => HASHED_ASSET_REGEX.test(fileName));

  return hashedAssets.length > 0 && hashedAssets.every((fileName: string) => APP_FILES.has(`assets/${fileName}`));
};

// Fetch the given request and make sure that we got a cacheable response.

const fetchCacheable = async (request: Request | string): Promise<Response> => {
  const response = await fetch(request);

  if (!isCacheable(response)) {
    throw new Error(`Failed to fetch ${typeof request === 'string' ? request : request.url} (${response.status}).`);
  }

  return response;
};

// Install our service worker by precaching index.html and our hashed assets.
// Note #1: we reuse the hashed assets that a previous version of our service worker cached, if any, since they cannot
//          have changed.
// Note #2: if anything cannot be precached, then our installation fails and our browser will try again later (e.g., the
//          next time OpenCOR's Web app is loaded), which means that our previous version (if any) remains in charge.
// Note #3: we skip waiting since our previous version (if any) only differs from us by what we precache, so we can take
//          over right away.
// Note #4: our installation also fails if index.html doesn't belong to the same build as us (see isOwnIndexHtml()),
//          e.g., if we are an old sw.js that is still being served while a new version of OpenCOR's Web app is being
//          deployed.

sw.addEventListener('install', (event: ExtendableEvent) => {
  event.waitUntil(
    (async () => {
      const appCache = await caches.open(APP_CACHE);
      const oldAppCacheNames = (await caches.keys()).filter(
        (cacheName: string) => cacheName.startsWith(`${CACHE_PREFIX}app|`) && cacheName !== APP_CACHE
      );

      const precacheFile = async (url: string): Promise<void> => {
        if (await appCache.match(url)) {
          return;
        }

        for (const oldAppCacheName of oldAppCacheNames) {
          const response = await (await caches.open(oldAppCacheName)).match(url);

          if (response) {
            await appCache.put(url, response);

            return;
          }
        }

        await appCache.put(url, await fetchCacheable(url));
      };

      await Promise.all([
        (async () => {
          const response = await fetchCacheable(new Request(scopeUrl, { cache: 'reload' }));

          if (!(await isOwnIndexHtml(response.clone()))) {
            throw new Error('index.html does not belong to the same build as our service worker.');
          }

          await appCache.put(scopeUrl, response);
        })(),
        ...__SW_APP_FILES__.map((file: string) => precacheFile(new URL(file, scopeUrl).href))
      ]);

      await sw.skipWaiting();
    })()
  );
});

// Delete the caches of our previous versions, unless a page that was open when we got activated is still open.
// Note: such a page may run a previous version of OpenCOR's Web app and, if so, it may still need to (lazily) load some
//       of the files of that version, possibly while offline. We don't know which version a page runs, so we keep the
//       caches of our previous versions until all those pages have been closed or reloaded. The IDs of those pages are
//       kept in our state cache since our global variables don't survive our service worker being stopped.

const deleteOldCachesIfUnused = async (): Promise<void> => {
  const stateCache = await caches.open(STATE_CACHE);
  const staleClientsResponse = await stateCache.match(STALE_CLIENTS_KEY);

  if (staleClientsResponse) {
    const staleClientIds = (await staleClientsResponse.json()) as string[];
    const clientIds = new Set(
      (await sw.clients.matchAll({ type: 'window', includeUncontrolled: true })).map(
        (client: { readonly id: string }) => client.id
      )
    );

    if (staleClientIds.some((clientId: string) => clientIds.has(clientId))) {
      return;
    }
  }

  await Promise.all((await oldCacheNames()).map((cacheName: string) => caches.delete(cacheName)));
  await stateCache.delete(STALE_CLIENTS_KEY);
};

// Activate our service worker by taking control of the pages that are not controlled by us yet (e.g., the one that
// registered us for the first time) and by deleting the caches of our previous versions, unless they may still be
// needed (see deleteOldCachesIfUnused()).

sw.addEventListener('activate', (event: ExtendableEvent) => {
  event.waitUntil(
    (async () => {
      const clientIds = (await sw.clients.matchAll({ type: 'window', includeUncontrolled: true })).map(
        (client: { readonly id: string }) => client.id
      );

      await (await caches.open(STATE_CACHE)).put(
        STALE_CLIENTS_KEY,
        new Response(JSON.stringify(clientIds), { headers: { 'Content-Type': 'application/json' } })
      );

      await sw.clients.claim();
      await deleteOldCachesIfUnused();
    })()
  );
});

// Handle a navigation to OpenCOR's Web app (network first) or a request for one of our cacheable files (cache first).
// Note #1: OpenCOR's Web app checks whether libOpenCOR's glue and our CellDL runtime are served using a HEAD request
//          (see src/common/initialisation.ts and src/common/celldlRuntime.ts), so we answer such a request from our
//          cache too, or it would fail when offline.
// Note #2: our cached copy of index.html has the cross-origin isolation headers with which it was served, so OpenCOR's
//          Web app remains cross-origin isolated when it is loaded from our cache.

const handleNavigation = async (event: FetchEvent): Promise<Response> => {
  // A navigation means that a page may have been closed or reloaded, so check whether we can delete the caches of our
  // previous versions.

  event.waitUntil(deleteOldCachesIfUnused());

  try {
    const response = await fetch(event.request);

    if (isCacheable(response) && !response.redirected) {
      const responseCopy = response.clone();

      event.waitUntil(
        (async () => {
          if (await isOwnIndexHtml(responseCopy.clone())) {
            await (await caches.open(APP_CACHE)).put(scopeUrl, responseCopy);
          }
        })()
      );
    }

    return response;
  } catch (error: unknown) {
    const cachedResponse = await (await caches.open(APP_CACHE)).match(scopeUrl);

    if (cachedResponse) {
      return cachedResponse;
    }

    throw error;
  }
};

// Keep track of the files that are being written to our caches.
// Note: a file only gets written to our cache once it has been fully downloaded, which may take a while for a large
//       file (e.g., libOpenCOR's WASM). Meanwhile, OpenCOR's Web app may ask us to cache that file (see our message
//       handler below) or fetch it again, so we wait for its write to have completed rather than download it again.

const pendingCacheWrites = new Map<string, Promise<void>>();

const trackCacheWrite = (url: string, write: Promise<void>): Promise<void> => {
  const trackedWrite: Promise<void> = write.finally(() => {
    if (pendingCacheWrites.get(url) === trackedWrite) {
      pendingCacheWrites.delete(url);
    }
  });

  pendingCacheWrites.set(url, trackedWrite);

  return trackedWrite;
};

const pendingCacheWrite = async (url: string): Promise<void> => {
  try {
    await pendingCacheWrites.get(url);
  } catch {
    // The write failed, in which case the file is not cached and the caller will have to fetch it.
  }
};

const handleCacheableFile = async (event: FetchEvent, cacheName: string): Promise<Response> => {
  const request = event.request;

  await pendingCacheWrite(request.url);

  const cachedResponse = await cachedFile(request.url, cacheName);

  if (cachedResponse) {
    return request.method === 'HEAD'
      ? new Response(null, {
          status: cachedResponse.status,
          statusText: cachedResponse.statusText,
          headers: cachedResponse.headers
        })
      : cachedResponse;
  }

  const response = await fetch(request);

  if (request.method === 'GET' && isCacheable(response)) {
    const responseCopy = response.clone();

    event.waitUntil(
      trackCacheWrite(
        request.url,
        (async () => {
          await (await caches.open(cacheName)).put(request.url, responseCopy);
        })()
      )
    );
  }

  return response;
};

sw.addEventListener('fetch', (event: FetchEvent) => {
  const request = event.request;

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return;
  }

  const url = new URL(request.url);

  if (request.mode === 'navigate') {
    if (
      request.method === 'GET' &&
      url.origin === scope.origin &&
      (url.pathname === scope.pathname || url.pathname === `${scope.pathname}index.html`)
    ) {
      event.respondWith(handleNavigation(event));
    }

    return;
  }

  const cacheName = cacheNameFor(url);

  if (cacheName) {
    event.respondWith(handleCacheableFile(event, cacheName));
  }
});

// Cache the given files, if they are cacheable and not already cached.
// Note: OpenCOR's Web app sends us the URL of the files it has fetched (see src/common/serviceWorker.ts), so that we
//       can cache those that we didn't get to see, i.e. those that were fetched before we took control of it (e.g., the
//       first time it gets loaded or when we have just been updated).

sw.addEventListener('message', (event: ExtendableMessageEvent) => {
  const data = event.data as { type?: unknown; urls?: unknown } | null;

  if (data?.type !== 'cache-urls' || !Array.isArray(data.urls)) {
    return;
  }

  // Note: a page has just sent us a message, so it may have replaced a page that was closed or reloaded, hence we also
  //       check whether we can delete the caches of our previous versions.

  event.waitUntil(
    Promise.all([
      deleteOldCachesIfUnused(),
      ...data.urls.map(async (rawUrl: unknown) => {
        try {
          // Note: URL.canParse() would be simpler, but it is not available on older versions of Safari (on iOS in
          //       particular), hence we let new URL() throw an exception (which we ignore) if the URL is invalid.

          const url = new URL(String(rawUrl));
          const cacheName = cacheNameFor(url);

          if (!cacheName) {
            return;
          }

          await pendingCacheWrite(url.href);

          if ((await cachedFile(url.href, cacheName)) || pendingCacheWrites.has(url.href)) {
            return;
          }

          await trackCacheWrite(
            url.href,
            (async () => {
              const response = await fetch(url.href, { mode: url.origin === scope.origin ? 'same-origin' : 'cors' });

              if (isCacheable(response)) {
                await (await caches.open(cacheName)).put(url.href, response);
              }
            })()
          );
        } catch {
          // The URL is invalid or we couldn't fetch its file, in which case we will cache it the next time it gets
          // fetched.
        }
      })
    ])
  );
});

export {};
