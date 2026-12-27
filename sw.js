// 离线可用：第一次打开时把程序存下来，有新版本时下次打开生效
const V = 'gojuon-12';
const FILES = ['./', 'app.css', 'manifest.webmanifest', 'img/icon-180.png', 'img/icon-192.png', 'js/app.js', 'js/ui.js', 'js/nav.js', 'js/data.js', 'js/strokes.js', 'js/glyph.js', 'js/srs.js', 'js/study.js', 'js/lesson.js', 'js/drill.js', 'js/tone.js', 'js/table.js', 'js/audio.js', 'js/store.js', 'js/pack.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('gojuon-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
