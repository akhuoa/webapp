import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vite from 'vite';

import { shortSha256 } from './hash.ts';

// A Vite plugin to generate the service worker of OpenCOR's Web app (i.e. sw.js), which makes it installable and usable
// offline (see src/sw.ts).
// Note #1: our service worker is not part of our bundle (it must be served from a fixed URL), so we compile it
//          ourselves and write it next to index.html once our bundle has been written, i.e. once we know our hashed
//          assets.
// Note #2: our service worker gets registered by OpenCOR's Web app, but only if __OPENCOR_SERVICE_WORKER__ is true (see
//          src/common/serviceWorker.ts), which we only do when building OpenCOR's Web app (i.e. not when running it in
//          development mode since there is no sw.js then). OpenCOR (see electron.vite.config.ts) never registers it.
// Note #3: the given runtime cache ID must change whenever the versioned external files that our service worker caches
//          at runtime change (e.g., a new version of libOpenCOR), so that our old copies get deleted.
// Note #4: sw.js has a fixed name, so it must never be cached for long (see public/.htaccess) and it must be uploaded
//          after our hashed assets and index.html when deploying our Web app (see .github/workflows/cd.yml and
//          .github/workflows/cddev.yml), so that it never precaches files that are not available yet.

const SW_SOURCE = path.join(import.meta.dirname, '..', 'src', 'sw.ts');
const SW_FILE_NAME = 'sw.js';

export const serviceWorkerPlugin = (runtimeCacheId: string): vite.Plugin => {
  return {
    name: 'opencor-service-worker',
    config(_config, env) {
      return {
        define: {
          __OPENCOR_SERVICE_WORKER__: JSON.stringify(env.command === 'build')
        }
      };
    },
    async writeBundle(outputOptions, bundle) {
      // Determine our hashed assets and the ID of the cache in which they get precached.

      const indexHtml = bundle['index.html'];

      if (indexHtml?.type !== 'asset') {
        throw new Error('index.html could not be found in our bundle.');
      }

      const appFiles = Object.keys(bundle)
        .filter((fileName: string) => fileName.startsWith('assets/') && !fileName.endsWith('.map'))
        .sort();
      const appCacheId = shortSha256(JSON.stringify(appFiles) + indexHtml.source.toString());

      // Compile our service worker and replace its placeholders.

      let code = (await vite.transformWithOxc(fs.readFileSync(SW_SOURCE, 'utf8'), SW_SOURCE)).code;

      for (const [placeholder, value] of Object.entries({
        __SW_APP_CACHE_ID__: appCacheId,
        __SW_APP_FILES__: appFiles,
        __SW_RUNTIME_CACHE_ID__: shortSha256(runtimeCacheId)
      })) {
        if (!code.includes(placeholder)) {
          throw new Error(`${placeholder} could not be found in our service worker.`);
        }

        code = code.replaceAll(placeholder, JSON.stringify(value));
      }

      // Our service worker is a module as far as TypeScript is concerned (so that its declarations remain local to it),
      // but it must be a classic script for our browser (module service workers are not supported everywhere), so we
      // remove its empty export statement.

      code = code.replace(/^export\s*\{\s*\};?\s*$/m, '');

      if (/^\s*(import|export)\b/m.test(code)) {
        throw new Error('Our service worker must not import or export anything.');
      }

      fs.writeFileSync(path.join(outputOptions.dir ?? 'dist', SW_FILE_NAME), code);
    }
  };
};
