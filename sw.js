// からだ天気 service worker
// アプリ本体はキャッシュ優先、気象データは通信優先（圏外のときは最後に取れたデータを返す）
const SHELL = 'karada-shell-v1';
const DATA = 'karada-data-v1';
const FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== SHELL && k !== DATA).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;

  if (url.hostname === 'api.open-meteo.com') {
    // 地点ごとに1件だけ持つ（時刻で変わるクエリは無視してキーを作る）
    const key = `${url.origin}/cache?lat=${url.searchParams.get('latitude')}&lon=${url.searchParams.get('longitude')}`;
    e.respondWith(
      fetch(e.request)
        .then(res => {
          if (res.ok) { const copy = res.clone(); caches.open(DATA).then(c => c.put(key, copy)); }
          return res;
        })
        .catch(() => caches.open(DATA).then(c => c.match(key)).then(r => r || Response.error()))
    );
    return;
  }

  if (url.origin === self.location.origin) {
    // 本体：キャッシュを即返しつつ裏で更新
    e.respondWith(
      caches.open(SHELL).then(c => c.match(e.request, { ignoreSearch: true }).then(hit => {
        const net = fetch(e.request).then(res => { if (res.ok) c.put(e.request, res.clone()); return res; }).catch(() => hit);
        return hit || net;
      }))
    );
  }
});
