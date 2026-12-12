/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-7e5eb42b'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "registerSW.js",
    "revision": "402b66900e731ca748771b6fc5e7a068"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "910442b2a2c3bb7160da67cf813ba9bc"
  }, {
    "url": "pwa-512x512.png",
    "revision": "f47bfeea404438956211908313d356f8"
  }, {
    "url": "pwa-192x192.png",
    "revision": "cabe56e9be064f972a4f5ceeb663c0c0"
  }, {
    "url": "index.html",
    "revision": "74a96ba7425f82ee303a68415eddbc14"
  }, {
    "url": "icon.svg",
    "revision": "c751611ea3f471c21ad1e4b6f1a8f683"
  }, {
    "url": "firebase-config.js",
    "revision": "a317ed12d9519ecff171126b8f1053ca"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "a641d4d64e24e17f4d58e1ee94e42904"
  }, {
    "url": "assets/index-DcMM5N--.css",
    "revision": null
  }, {
    "url": "assets/index-B0pttt6Y.js",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "a641d4d64e24e17f4d58e1ee94e42904"
  }, {
    "url": "firebase-config.js",
    "revision": "a317ed12d9519ecff171126b8f1053ca"
  }, {
    "url": "icon.svg",
    "revision": "c751611ea3f471c21ad1e4b6f1a8f683"
  }, {
    "url": "og-image.jpg",
    "revision": "6c6bf1242051aa2195e65a92fe489770"
  }, {
    "url": "pwa-192x192.png",
    "revision": "cabe56e9be064f972a4f5ceeb663c0c0"
  }, {
    "url": "pwa-512x512.png",
    "revision": "f47bfeea404438956211908313d356f8"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "910442b2a2c3bb7160da67cf813ba9bc"
  }, {
    "url": "manifest.webmanifest",
    "revision": "ebc9c430d729655b1e3e62c3b00db29a"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));

}));
