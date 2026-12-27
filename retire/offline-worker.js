// Retire this site's previous offline build without touching local progress or other sites.
self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      const scope = self.registration.scope;
      if (new URL(scope).pathname !== "/OpenScienceBasedLearningPlatform/")
        return;
      try {
        for (const key of await caches.keys()) {
          if (
            key === "osblp-public-texts:" + scope ||
            key.startsWith("osblp-public-shell:" + scope + ":")
          ) {
            await caches.delete(key);
          }
        }
      } finally {
        await self.registration.unregister();
      }
    })(),
  ),
);
