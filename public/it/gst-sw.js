// GST Return Desk offline copy: only the GST page and its own files. (Before, this worker kept a copy of every KMR page it saw, without limit.)
const V='gst-desk-v2',OWN=/^\/it\/(gst(\.html)?|company-config\.js|apps\/(sso|kmr-[a-z]+|back|standards)\.js)$/;
const WIDE=new URL(self.registration.scope).pathname==='/it/';
if(WIDE)importScripts('/it/tsk-sw.js');   // an old installation that sits on all KMR pages: it now only passes on the ActionTrack notifications and touches no page
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>/^gst-desk-/.test(n)&&(WIDE||n!==V)).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
if(!WIDE)self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!OWN.test(u.pathname))return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const c=r.clone();caches.open(V).then(k=>k.put(u.pathname,c)).catch(()=>{})}return r}).catch(()=>caches.match(u.pathname)));
});
