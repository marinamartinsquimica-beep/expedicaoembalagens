const CACHE="expedicao-homologacao-0.2.3", ASSETS=["./","./index.html","./manifest.json","./icon-192.png","./icon-512.png","./catalogo.json","./estoque.js","./xlsx.full.min.js"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS))));
self.addEventListener("activate",e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith("expedicao-homologacao-")&&k!==CACHE)await caches.delete(k);await self.clients.claim()})()));
self.addEventListener("message",e=>{if(e.data?.type==="SKIP_WAITING")self.skipWaiting()});
self.addEventListener("fetch",e=>{if(e.request.method!=="GET"||new URL(e.request.url).origin!==self.location.origin)return;if(new URL(e.request.url).pathname.endsWith("/version.json")){e.respondWith(fetch(e.request,{cache:"no-store"}));return}e.respondWith((async()=>{try{const r=await fetch(e.request);return r}catch{const c=await caches.open(CACHE);return await c.match(e.request)||await c.match("./index.html")}})())});
