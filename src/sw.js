self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate" ||
      new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(request).catch(() => new Response(
    '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>SmartDine offline</title><main style="font:18px/1.5 system-ui;color:#064e3b;margin:16vh auto;max-width:26em;padding:2em"><strong>SmartDine</strong><h1>You’re offline</h1><p>Reconnect to view live orders and bills. Check your order status before trying again.</p><a href="" style="color:inherit">Try again</a></main>',
    {headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}}
  )));
});
