/* 離線快取（Kidsgame 網上版遊戲共用；deploy.py 同 index.html 一齊上載）
   有網開過一次之後，冇網都開到（iPad 加咗去主螢幕最穩陣：Safari 唔會清走主螢幕 app 嘅資料）
   - 開遊戲：先用快取嗰份 index.html（即刻開，冇網都得）；背景睇吓網上有冇新版（ETag 唔同），有就成份落快取，下次開就係新版
   - 遊戲自己嘅「更新」掣（河馬星球、河馬大出走）會直接寫呢個快取，撳完即刻用新版
   - 淨係管遊戲網頁本身；其他（例如「更新」掣查版本嘅 ?check=）照舊上網
   遊戲本身已經唔使上網（three.js、模型、字型全部喺 index.html 入面，見 tools/offline.py） */
const CACHE = 'kidsgame-offline-v1';          // 改咗就要同時改 tools/offline.py、河馬星球/src/hub.js、河馬大出走/src/app.js
const APP = new URL('./', self.registration.scope).href;
const APP_PATH = new URL(APP).pathname;
const GAP = 10 * 60 * 1000;                   // 背景查新版：最多十分鐘一次
let lastCheck = 0;

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(fill()); });
// 唔好刪其他快取：pi-ths.github.io 底下幾隻遊戲（kid2、hulk⋯）共用同一個網域，各自用自己網址做鎖匙
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

// 第一次：將而家個網頁放入快取（啱啱先開過，通常由瀏覽器快取攞，唔使再下載）
async function fill() {
  try {
    const c = await caches.open(CACHE);
    if (await c.match(APP)) return;
    const r = await fetch(APP);
    if (r.ok) await c.put(APP, r);
  } catch (e) { /* 冇網：下次開再試 */ }
}

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || r.mode !== 'navigate') return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin || (u.pathname !== APP_PATH && u.pathname !== APP_PATH + 'index.html')) return;
  e.respondWith(serve(e));
});

async function serve(e) {
  const c = await caches.open(CACHE);
  const hit = await c.match(APP);
  if (hit) { e.waitUntil(refresh(c, hit)); return hit; }
  try {
    const r = await fetch(APP, { cache: 'no-cache' });
    if (r.ok) e.waitUntil(c.put(APP, r.clone()).catch(() => {}));
    return r;
  } catch (err) {
    return new Response(OFFLINE_PAGE, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } });
  }
}

// 背景查新版：HEAD 睇 ETag（冇就睇 Last-Modified），唔同先成份下載；落晒先換（落到一半斷網就保留舊版）
async function refresh(c, hit) {
  if (Date.now() - lastCheck < GAP) return;
  lastCheck = Date.now();
  try {
    const h = await fetch(APP, { method: 'HEAD', cache: 'no-store' });
    if (!h.ok) return;
    const tag = r => r.headers.get('etag') || r.headers.get('last-modified') || '';
    if (!tag(h) || tag(h) === tag(hit)) return;
    const r = await fetch(APP, { cache: 'no-store' });
    if (r.ok) await c.put(APP, r);
  } catch (err) { /* 冇網：用住舊版 */ }
}

const OFFLINE_PAGE = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
  + '<title>未有離線版</title><body style="font:20px/1.6 -apple-system,sans-serif;text-align:center;padding:12vh 8vw;background:#a8d8f4;color:#234">'
  + '<p style="font-size:64px;margin:0">📶</p><p>呢部機未下載好遊戲。<br>連上網絡，再開一次就得（之後冇網都玩到）。</p>'
  + '<button onclick="location.reload()" style="font:inherit;padding:.5em 1.4em;border:0;border-radius:99px;background:#fff">再試</button></body>';
