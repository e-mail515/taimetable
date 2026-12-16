// サイト本体をキャッシュして、一度開いた端末なら圏外でも表示できるようにする。
// 電波があれば最新版を取って表示し（キャッシュも差し替える）、取れない・4秒以上かかるときだけキャッシュを返す。
// （以前は「キャッシュを先に返す」方式で、サイトを更新しても2回開くまで古いままだった）
// データ（GAS）は別オリジンなので触らない。データのオフライン表示は index.html 側の localStorage で、
// 写真は index.html 側の Cache Storage（tt-photos）で行う。
const CACHE = 'tt-v1';
const FILES = ['./', 'index.html', 'manifest.json'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)));
  self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    // 古い版のサイト本体だけ消す（バンドの写真 tt-photos は index.html が管理するので残す）
    .then(keys => Promise.all(keys.filter(k => /^tt-v\d+$/.test(k) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const net = fetch(r.url, { cache: 'no-cache' }).then(res => {
      if (res.ok) c.put(r.url, res.clone());
      return res;
    });
    e.waitUntil(net.catch(() => {}));
    const hit = await c.match(r, { ignoreSearch: true });
    if (!hit) return net;
    // 最新版を待つ。圏外・遅いときはキャッシュ
    const slow = new Promise(ok => setTimeout(() => ok(hit), 4000));
    return Promise.race([net.then(res => res.ok ? res : hit, () => hit), slow]);
  }));
});
