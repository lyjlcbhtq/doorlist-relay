const CACHE="doorlist-relay-shell-v2";
self.addEventListener("install",event=>{
  // Revalidate the entire shell, including modules still fresh in the HTTP cache.
  const files=["./","./index.html","./ui.mjs","./ledger.mjs","./styles.css","./badge.svg"];
  const requests=files.map(path=>new Request(new URL(path,self.registration.scope),{cache:"reload"}));
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(requests)).then(()=>self.skipWaiting()));
});
self.addEventListener("activate",event=>event.waitUntil(
  caches.delete("doorlist-relay-shell-v1").then(()=>self.clients.claim())
));
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET"||new URL(event.request.url).origin!==self.location.origin)return;
  if(event.request.mode==="navigate"){
    event.respondWith(fetch(event.request).catch(()=>caches.open(CACHE).then(c=>c.match(new URL("./index.html",self.registration.scope).href))));
  }else{
    event.respondWith(caches.open(CACHE).then(async cache=>(await cache.match(event.request))||fetch(event.request)));
  }
});
