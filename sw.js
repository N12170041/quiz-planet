/* CC 刷題星球：首次上線後離線可繼續使用（快取所有題庫與音樂） */
const CACHE_NAME = 'cc-quiz-planet-v1-20261030';
const FILES = ['./','./index.html','./styles.css','./questions.js','./app.js','./manifest.webmanifest','./assets/water-fluid.mp3','./assets/icon-192.png','./assets/icon-512.png'];
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(FILES)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(Promise.all([
    caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('cc-quiz-planet-') && key!==CACHE_NAME).map(key=>caches.delete(key)))),
    self.clients.claim()
  ]));
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  // 部分行動瀏覽器的音訊播放器使用 Range 請求；離線回應 206 才能正確拖動播放。
  if (event.request.headers.has('range')) {
    event.respondWith(caches.match(url.toString()).then(async cached => {
      if (!cached) return fetch(event.request);
      const data = await cached.arrayBuffer();
      const match = /^bytes=(\d+)-(\d*)$/.exec(event.request.headers.get('range') || '');
      if (!match) return cached;
      const start = Number(match[1]);
      if (start >= data.byteLength) return new Response(null, {status:416,headers:{'Content-Range':`bytes */${data.byteLength}`}});
      const requestedEnd = match[2] ? Number(match[2]) : data.byteLength - 1;
      const end = Math.min(requestedEnd, data.byteLength-1);
      return new Response(data.slice(start,end+1),{status:206,headers:{
        'Content-Type':cached.headers.get('Content-Type') || 'audio/mpeg',
        'Content-Range':`bytes ${start}-${end}/${data.byteLength}`,
        'Content-Length':String(end-start+1),'Accept-Ranges':'bytes'
      }});
    }));
    return;
  }
  event.respondWith(caches.match(event.request).then(cached=>cached || fetch(event.request).then(response=>{
    if (response.ok && response.type==='basic') { const copy=response.clone(); caches.open(CACHE_NAME).then(cache=>cache.put(event.request,copy)); }
    return response;
  })));
});
