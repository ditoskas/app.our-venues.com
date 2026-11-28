// Service worker for the offline door check-in page — see CLAUDE.md
// "Check-in". The page registers it with scope "<basePath>/checkin"
// (Service-Worker-Allowed lets a script served from /api/site/ control that).
//
// - The check-in page itself (navigation): network first, falling back to the
//   cached copy — so it opens with no connection after one online visit. The
//   cache key drops the query string, so the secret ?key=… is never a key.
// - /site/assets/* (content-hashed build files): cache first.
// - Other /site/* files: network first, cache fallback (dev-friendly).
// - Everything else, including the API, is left alone: the page keeps its
//   own offline data (snapshot + queued check-ins) in localStorage.
// The page also posts {type:"precache", urls} after registering, because the
// files of the very first visit were loaded before the worker existed.
const SW = String.raw`
const CACHE = "checkin-v1";
const PAGE_RE = /\/checkin\/?$/;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const pageKey = (url) => url.origin + url.pathname.replace(/\/$/, "");

async function put(key, response) {
  if (!response || !response.ok || response.type === "opaque") return;
  const cache = await caches.open(CACHE);
  await cache.put(key, response.clone());
}

async function networkFirst(request, key, timeoutMs) {
  try {
    const response = await Promise.race([
      fetch(request),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), timeoutMs)),
    ]);
    await put(key, response);
    return response;
  } catch (err) {
    const cached = await caches.match(key);
    if (cached) return cached;
    throw err;
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request.url);
  if (cached) return cached;
  const response = await fetch(request);
  await put(request.url, response);
  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate" && PAGE_RE.test(url.pathname)) {
    event.respondWith(networkFirst(request, pageKey(url), 5000));
  } else if (url.pathname.startsWith("/site/assets/")) {
    event.respondWith(cacheFirst(request));
  } else if (url.pathname.startsWith("/site/")) {
    event.respondWith(networkFirst(request, request.url, 5000));
  }
});

self.addEventListener("message", (event) => {
  const data = event.data || {};
  if (data.type !== "precache" || !Array.isArray(data.urls)) return;
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(
        data.urls.map(async (raw) => {
          try {
            const url = new URL(raw, self.location.origin);
            if (url.origin !== self.location.origin) return;
            const isPage = PAGE_RE.test(url.pathname);
            const response = await fetch(url.href, { credentials: "same-origin" });
            if (response.ok) await cache.put(isPage ? pageKey(url) : url.href, response);
          } catch (e) {
            /* offline or blocked — try again next visit */
          }
        })
      )
    )
  );
});
`;

export function GET() {
  return new Response(SW, {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Service-Worker-Allowed": "/",
      "Cache-Control": "no-cache",
    },
  });
}
