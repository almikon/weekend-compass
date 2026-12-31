import { offlineUrl } from "@/lib/trip/offline";

export function GET() {
  return new Response(`
    const viewer = new URL(${JSON.stringify(offlineUrl)}, self.location.origin).href;
    const cacheName = 'wc-offline-reader-v1';
    self.addEventListener('install', event => event.waitUntil((async () => {
      const response = await fetch(viewer, { credentials: 'omit', redirect: 'error', cache: 'no-store' });
      if (!response.ok || !response.headers.get('content-type')?.startsWith('text/html')) throw Error('Reader unavailable');
      await (await caches.open(cacheName)).put(viewer, response);
      await self.skipWaiting();
    })()));
    self.addEventListener('fetch', event => {
      if (event.request.mode !== 'navigate' || event.request.method !== 'GET' || event.request.url !== viewer) return;
      event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(viewer)) || fetch(event.request)));
    });
  `, { headers: { "Content-Type": "application/javascript", "Cache-Control": "no-cache" } });
}
