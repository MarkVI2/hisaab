// Network-first for the app shell: a launch always gets the newest version; the cached copy is only for offline.
// API calls are never cached.
const CACHE = 'shell-v2';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});

// Pushes carry no payload; ask the server which notice it is (generic text, no amounts or names).
const noticeToken = () => new Promise(res => {
  const o = indexedDB.open('fm', 1);
  o.onsuccess = () => { const r = o.result.transaction('kv').objectStore('kv').get('keys'); r.onsuccess = () => res(r.result?.noticeToken || r.result?.authToken); r.onerror = () => res(null); };
  o.onerror = () => res(null);
});
self.addEventListener('push', e => e.waitUntil((async () => {
  let n = { title: 'Hisaabdaar', body: 'Something needs your attention. Tap to open.', tab: 'today', tag: 'fm' };
  try {
    const token = await noticeToken(); // none: don't ask (a wrong token would use up a try for this network)
    const r = token && (await fetch('/api/notice', { headers: { authorization: 'Bearer ' + token } }));
    if (r?.ok) n = await r.json(); // a refused token keeps the generic text (never a notification titled "undefined")
  } catch {}
  // renotify: a repeat with the same tag (second test, another unsorted payment) must alert again, not silently replace.
  await self.registration.showNotification(n.title, { body: n.body, icon: 'icon.png', tag: n.tag, renotify: true, data: { tab: n.tab } });
})()));
// Tap: bring the app forward (or open it) on the right screen; a "sort" notice opens the category sheet.
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const tab = e.notification.data?.tab || 'today';
  e.waitUntil((async () => {
    const [win] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (win) { await win.focus().catch(() => {}); win.postMessage({ open: tab }); }
    else await self.clients.openWindow('./#' + tab);
  })());
});
