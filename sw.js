/* 世界の国クイズ ランチャー - オフライン用サービスワーカー
   ・ランチャー自身（このフォルダ直下）だけを担当する。
   ・flag/ guess/ は各フォルダの sw.js が担当するので、ここでは一切触らない。
   ・旧バージョン（ルート直下に国旗クイズ本体を置いていた頃）のキャッシュをここで破棄する。 */
const CACHE = 'kuniquiz-root-v1';
const PREFIX = 'kuniquiz-root-';
const LEGACY = ['flagquiz-v1', 'guessquiz-v1'];   // 旧ルート配置の残骸。消さないと古い画面が出る
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(
        ks.filter(k => (k.startsWith(PREFIX) && k !== CACHE) || LEGACY.includes(k))
          .map(k => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // flag/ guess/ 配下は各アプリの sw.js に任せる（横取りすると 1MB を二重にキャッシュしてしまう）
  const path = new URL(e.request.url).pathname;
  if (/\/(flag|guess)\//.test(path)) return;
  e.respondWith(
    caches.match(e.request, {ignoreSearch:true}).then(hit => hit || fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy)).catch(()=>{});
      return res;
    }).catch(() => caches.match('./index.html')))
  );
});
