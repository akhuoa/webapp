# OpenCOR

[OpenCOR](https://opencor.ws/) is a frontend to [libOpenCOR](https://opencor.ws/libopencor/), a library that can be used to organise, edit, simulate, and analyse [CellML](https://cellml.org/) files.

There are two versions of OpenCOR:

1. **OpenCOR:** a desktop application that can be run on [Intel](https://en.wikipedia.org/wiki/List_of_Intel_processors)-based and [ARM](https://en.wikipedia.org/wiki/ARM_architecture_family)-based [Windows](https://en.wikipedia.org/wiki/Microsoft_Windows), [Linux](https://en.wikipedia.org/wiki/Linux), and [macOS](https://en.wikipedia.org/wiki/MacOS) machines; and
2. **OpenCOR's Web app:** a [Web app](https://en.wikipedia.org/wiki/Web_application) that can be run on a Web browser.

Key characteristics:
- Built as a [Vue 3](https://vuejs.org/) component using the [Composition API](https://vuejs.org/guide/extras/composition-api-faq).
- Uses [PrimeVue](https://www.primefaces.org/primevue/) as its UI framework.
- Uses [Tailwind CSS](https://tailwindcss.com/) for styling.
- Can be used as a standalone Web app or embedded in a Vue 3 application.
- Uses [CSS containment](https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Containment) to prevent CSS leakage when OpenCOR is embedded in an application that doesn't use [PrimeVue](https://www.primefaces.org/primevue/) as its UI framework.

## Deployment

### Cross-origin isolation

OpenCOR's Web app relies on libOpenCOR's threaded WebAssembly (WASM) to run simulations in the browser. Threaded WASM requires [`SharedArrayBuffer`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer), which in turn requires the page to be served with **cross-origin isolation** headers.

When deploying OpenCOR's Web app, your Web server **must** send the following headers with the HTML document:

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Without these headers, OpenCOR's Web app will fail to initialise libOpenCOR and will not function.

The exact steps to set these headers depend on your Web server. Here are the steps for Apache:

1. **Enable `mod_headers`**. Ensure the `headers` module is enabled (e.g., `a2enmod headers` or add it to your modules list).
2. **Set headers on the HTML path**. In your virtual host config, add:

   ```apache
   <Location "/app">
       Header set Cross-Origin-Opener-Policy "same-origin"
       Header set Cross-Origin-Embedder-Policy "require-corp"
   </Location>
   ```

   Adjust the `Location` path to match the URL prefix where the Web app is served (here, we use `/app` assuming the Web app is served from `https://your-domain.com/app`).
3. **Reload Apache**. Apply the changes with `sudo apachectl reload` or the equivalent for your distribution.
4. **Verify**. Check the response headers on your deployed HTML page using:

   ```bash
   curl -I https://your-domain.com/app/
   ```

   You should see:

   ```http
   cross-origin-opener-policy: same-origin
   cross-origin-embedder-policy: require-corp
   ```

### libOpenCOR static files

OpenCOR's Web app bundles `libopencor.js` in its static assets during the build process. This file is downloaded from `https://opencor.ws/libopencor/downloads/wasm/<version>/libopencor.js` at build time and placed under the app's `public/` directory. As a result, it is served from the **same origin** as the HTML page, which is needed to run simulations in their own thread.

The threaded WASM file is **not** bundled. Instead, `libopencor.js` dynamically loads it at runtime from:

```
https://opencor.ws/libopencor/downloads/wasm/<version>/libopencor.wasm
```

Because this is a cross-origin request, the server at `opencor.ws` sends the following headers on WASM files:

```http
Access-Control-Allow-Origin: *
Cross-Origin-Embedder-Policy: require-corp
Cross-Origin-Resource-Policy: cross-origin
```

If you wish to self-host the WASM file (e.g., to avoid depending on `opencor.ws`), then you must serve it with the same headers. You can do this by placing a `.htaccess` file in the same directory as the WASM file with the following content:

```apache
Header set Access-Control-Allow-Origin "*"
Header set Cross-Origin-Embedder-Policy "require-corp"
Header set Cross-Origin-Resource-Policy "cross-origin"
```

In addition, you will need to update the `locateFile` callback in `src/renderer/src/common/initialisation.ts` to point to your own URL.

### Embedding the `@opencor/opencor` package

The `@opencor/opencor` package does **not** ship libOpenCOR or CellDL Editor. Instead, OpenCOR loads them at runtime, either from your application or from `https://opencor.ws`.

#### libOpenCOR

At runtime, OpenCOR first tries to import `libopencor.js` from your application, using the following URL (relative to your page's base URL):

```
libopencor/downloads/wasm/<version>/libopencor.js
```

where `<version>` is the value of the `libopencorVersion` field in the package's `package.json` file. If your application doesn't serve it, then OpenCOR fetches it from `https://opencor.ws/libopencor/downloads/wasm/<version>/libopencor.js` and imports it from a [blob URL](https://developer.mozilla.org/en-US/docs/Web/API/URL/createObjectURL_static), so that its pthread workers are same-origin. If your application uses a [Content Security Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP), then this requires:

- `connect-src` to allow `https://opencor.ws` (which is needed for the threaded WASM file anyway); and
- `script-src` and `worker-src` to allow `blob:`.

If you would rather not fetch `libopencor.js` from `https://opencor.ws`, then you can self-host it by downloading it from `https://opencor.ws/libopencor/downloads/wasm/<version>/libopencor.js` and serving it, as a JavaScript file, from the above URL. Note that `worker-src` must still allow `blob:` since, on the Web, `libopencor.js` always spawns its pthread workers from blob URLs. Make sure to do this again whenever you update the `@opencor/opencor` package, since `<version>` will then change.

#### CellDL Editor

CellDL Editor is big, so OpenCOR only loads it the first time that a CellDL file is opened. It first tries to import it from your application, using the following URL (relative to your page's base URL):

```
celldl/<hash>/celldl.js
```

where `<hash>` identifies the build of CellDL Editor used by your version of the `@opencor/opencor` package. If your application doesn't serve it, then OpenCOR imports it from `https://opencor.ws/app/celldl/<hash>/celldl.js`, along with the other JavaScript and WASM files that it needs from the same folder. If your application uses a [Content Security Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP), then this requires `script-src` and `connect-src` to allow `https://opencor.ws`. Also, whether or not CellDL Editor is imported from `https://opencor.ws`, `connect-src` must allow `data:` since CellDL Editor fetches one of its WASM files from a data URL.

If you would rather not import CellDL Editor from `https://opencor.ws`, then you can self-host it by serving the `celldl/<hash>/` folder of OpenCOR's Web app from the above URL. That folder can be found in the archive of OpenCOR's Web app that comes with the [release](https://github.com/opencor/webapp/releases) matching your version of the `@opencor/opencor` package. Make sure to do this again whenever you update the `@opencor/opencor` package, since `<hash>` may then change.

## Usage

OpenCOR accepts the following props:

| Name       | Type                                | Default    | Description                                                                                                                  |
| ---------- | ----------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `omex`     | `string` \| `Uint8Array`            | `null`     | The [OMEX file](https://combinearchive.org/) to use, as a URL string or raw OMEX bytes.                                      |
| `theme`    | `'light'` \| `'dark'` \| `'system'` | `'system'` | The theme to use. It can be changed at any time (e.g., to follow the light/dark mode of your application, see below).        |
| `hostFont` | `boolean`                           | `false`    | Whether to use the font of your application for OpenCOR's UI. OpenCOR's graphs always use their own font, so that their layout doesn't change. |

- **main.ts:**

```typescript
import { createApp } from 'vue';

import App from './App.vue';

createApp(App).mount('#app');
```

### No `omex` prop provided

When no `omex` prop is provided, the component gives access to all of OpenCOR's features.

- **App.vue:**

```vue
<template>
  <OpenCOR />
</template>

<script setup lang="ts">
import OpenCOR from '@opencor/opencor';
</script>
```

### `omex` prop provided

When an `omex` prop is provided, the component goes straight into OpenCOR's simulation mode, using the specified OMEX file.

- **App.vue:**

```vue
<template>
  <OpenCOR omex="https://raw.githubusercontent.com/opencor/webapp/refs/heads/main/tests/models/ui/lorenz.omex" />
</template>

<script setup lang="ts">
import OpenCOR from '@opencor/opencor';
</script>
```

### Following the light/dark mode of your application

The `theme` prop is reactive, so OpenCOR can follow the light/dark mode of your application, whether the user toggles it or it is based on the system's settings. For instance, using [VueUse](https://vueuse.org/core/useDark/)'s `useDark()`:

- **App.vue:**

```vue
<template>
  <OpenCOR :theme="isDark ? 'dark' : 'light'" />
</template>

<script setup lang="ts">
import OpenCOR from '@opencor/opencor';
import { useDark } from '@vueuse/core';

const isDark = useDark();
</script>
```

Each instance of OpenCOR has its own theme, so different instances can use different themes.

- **Exposed methods:**

  OpenCOR always exposes the following method:

  - `changelog()`: returns the changes for all the versions of OpenCOR up to the current one, as an array of `{ version: string; changes: { type: 'added' | 'removed' | 'improved' | 'fixed'; description: string }[] }` objects (see `OpenCORChangelogEntry`), from the newest version to the oldest one. A description may use a small subset of Markdown, i.e. `` `code` ``, `**bold**`, and `*italic*` (which cannot be nested).

  OpenCOR also always exposes the following methods, which only have an effect when an `omex` prop is provided:

  - `trackSimulationData(modelParameters: string[])`: adds the given parameter names to the list of tracked simulation data.
  - `untrackSimulationData(modelParameters: string[])`: removes the given parameter names from the list of tracked simulation data.
  - `untrackAllSimulationData()`: clears the list of tracked simulation data.

  A parameter name is a string that identifies a parameter in the model and consists of the component in which the parameter is located and the name of the parameter itself, separated by a slash. For instance, `main/x` identifies the `x` parameter in the `main` component.

### Style isolation

OpenCOR renders itself within a [shadow root](https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_shadow_DOM), so:

- your application's styles (e.g., those of a UI framework like Element Plus or of a documentation site like VitePress) don't affect OpenCOR; and
- OpenCOR's styles (including those of PrimeVue, which OpenCOR uses with its own theme) don't affect your application.

This means that:

- OpenCOR's styles are injected into its shadow root, so there is no need to import `@opencor/opencor/style.css` anymore (it is now an empty file, which is only kept for backward compatibility);
- OpenCOR's internals cannot be restyled from your application; and
- OpenCOR's only styles in your application's document are a `@font-face` rule for [PrimeIcons](https://primevue.org/icons/) (since `@font-face` rules don't apply within a shadow root in all browsers) and a rule that never matches anything, but which PrimeVue needs to position its overlays.

## Actions

OpenCOR can be asked to do something (e.g., open a file) through an action, which can be passed to it in three different ways:

| Way                                                                         | Handled by                                                                                                                         | Example                                             |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| An `opencor://<action>` link                                                | OpenCOR                                                                                                                            | `opencor://openAboutDialog`                         |
| A `web+opencor://<action>` link                                             | OpenCOR's Web app, when installed (only in a [Chromium](<https://en.wikipedia.org/wiki/Chromium_(web_browser)>)-based Web browser) | `web+opencor://openAboutDialog`                     |
| The URL of OpenCOR's Web app with `?opencor://<action>` as its query string | OpenCOR's Web app                                                                                                                  | `https://opencor.ws/app/?opencor://openAboutDialog` |

The following actions are supported (their name is case insensitive):

- `openAboutDialog`: opens the About dialog;
- `openSettingsDialog`: opens the Settings dialog;
- `openFile/<file>`: opens the given file; and
- `openFiles/<file>%7C<file>%7C...`: opens the given files (at least two), which are separated by an encoded `|` (i.e. `%7C`).

where `<file>` is either:

- a URL (e.g., `https://raw.githubusercontent.com/opencor/webapp/refs/heads/main/tests/models/lorenz.cellml`);
- an absolute file path (with OpenCOR's Web app, only that of a file in a folder to which access has been granted using `Grant Access...` in the `Folder Access` submenu of the `File` menu, e.g., `/path/to/models/model.cellml` if access has been granted to the `models` folder); or
- a data URL of a zipped CellML file (i.e. `data:application/x.vnd.zip-cellml+zip;base64,...`) or of a COMBINE archive (i.e. `data:application/zip;base64,...`).

Notes:

- The arguments of an action are not decoded, so that a URL can contain encoded characters (e.g., `%20`), except for absolute file paths, which must be encoded if they contain a space or a non-ASCII character (e.g., `/Users/John%20Smith/model.cellml`). This is also why the files of an `openFiles` action must be separated by an encoded `|`. An encoded `|` is only considered to be a separator if it is followed by the start of a file (i.e. a URL, an absolute file path, or a data URL), so a URL may itself contain an encoded `|` (e.g., in its query string).
- With OpenCOR's Web app, a data URL can also be given in the hash of the URL (e.g., `https://opencor.ws/app/?opencor://openFile/#data:application/zip;base64,...`), so that it doesn't get sent to the server (and doesn't count towards the server's URL length limit).
- When it gets a `web+opencor://` link, OpenCOR's Web app gets the whole link encoded by the Web browser, which it then decodes once, so the link is handled exactly as if it was an `opencor://` link.
- Once OpenCOR's Web app has handled the action in its URL, it removes it from its URL.
- An action that is not supported (or an `openFile` action with several files or an `openFiles` action with only one file) is reported as such.
- The actions can be tested using [`tests/urischeme/index.html`](https://github.com/opencor/webapp/blob/main/tests/urischeme/index.html), which must be opened in a Web browser that passes custom schemes to the operating system.
