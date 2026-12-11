const CACHE='minha-rotina-shell-v6';
const SHELL=['/','/icon.svg','/brand-logo.svg','/brand-logo-light.svg','/app-icon.svg','/icon-192.png','/icon-512.png','/manifest.webmanifest'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('minha-rotina-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('push',event=>event.waitUntil((async()=>{
 let payload={};
 try{payload=event.data?.json()||{};}catch{}
 const title=typeof payload.title==='string'&&payload.title.trim()?payload.title:'Lembrete da sua rotina';
 const body=typeof payload.body==='string'&&payload.body.trim()?payload.body:'Abra o Minha rotina para conferir.';
 await self.registration.showNotification(title,{
  body,
  tag:typeof payload.tag==='string'?payload.tag:undefined,
  icon:'/icon-192.png',
  badge:'/icon-192.png',
  data:{url:'/',dedupeKey:typeof payload.dedupeKey==='string'?payload.dedupeKey:''}
 });
})()));
self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil((async()=>{
 const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
 const open=clients.find(client=>new URL(client.url).origin===self.location.origin);
 if(open){open.postMessage({type:'OPEN_TODAY'});await open.focus();return;}
 await self.clients.openWindow('/');
})());});
// Cache apenas dos arquivos do aplicativo, nunca da sessão ou dos dados da conta.
self.addEventListener('fetch',e=>{const url=new URL(e.request.url);if(e.request.method!=='GET'||url.origin!==self.location.origin||url.search)return;if(!SHELL.includes(url.pathname)&&!url.pathname.startsWith('/assets/'))return;e.respondWith(fetch(e.request).then(r=>{if(r.ok){const copy=r.clone();e.waitUntil(caches.open(CACHE).then(c=>c.put(e.request,copy)));}return r;}).catch(async()=>await caches.match(e.request)||Response.error()));});
