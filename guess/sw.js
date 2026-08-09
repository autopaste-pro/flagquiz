/* 世界の国あてクイズ（推理モード） - オフライン用サービスワーカー
   キャッシュ名は必ず 'kuniquiz-guess-' で始めること。activate で消すのは自分の接頭辞の
   ものだけ。Cache Storage はオリジン単位で共有なので、接頭辞で絞らないと
   もう一方のアプリのオフラインキャッシュまで巻き添えで消える。 */
const CACHE = 'kuniquiz-guess-v1';
const PREFIX = 'kuniquiz-guess-';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, {ignoreSearch:true}).then(hit => hit || fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy)).catch(()=>{});
      return res;
    }).catch(() => caches.match('./index.html')))
  );
});
