// يحفظ نسخة من الصفحة في الجهاز عشان تفتح حتى لو النت مقطوع
const CACHE = 'nujoom-v22';
const SHELL = ['./icon-192.png', './', './index.html', './app.js', './templates.js', './style.css', './firebase-config.js', './manifest.webmanifest', './icon.svg'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const cacheable = sameOrigin || url.hostname === 'www.gstatic.com' || url.hostname.endsWith('fonts.googleapis.com') || url.hostname.endsWith('fonts.gstatic.com');
  if (!cacheable) return; // قاعدة البيانات نفسها تتعامل مع وضع عدم الاتصال
  // الشبكة أولاً لملفات الصفحة (عشان التحديثات توصل)، وإذا ما في نت نرجع للنسخة المحفوظة
  // ملفاتنا نجيبها من السيرفر مباشرة بدون ذاكرة المتصفح (GitHub يخليها ١٠ دقايق) عشان التحديث يوصل على طول
  e.respondWith(
    (sameOrigin && req.mode !== 'navigate' ? fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }) : fetch(req)).then(res => {
      if (res && (res.ok || res.type === 'opaque')) {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: sameOrigin }).then(r => r || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
  );
});

// إشعار من السيرفر (يوصل حتى لو التطبيق مقفل)
self.addEventListener('push', e => {
  let j = {}; try { j = e.data ? e.data.json() : {}; } catch { j = { data: { body: e.data && e.data.text() } }; }
  const d = j.data || {}; const n = j.notification || {};
  e.waitUntil(self.registration.showNotification(d.title || n.title || '⭐ نجوم البيت', {
    body: d.body || n.body || '', icon: 'icon-192.png', badge: 'icon-192.png', lang: 'ar', dir: 'rtl',
    tag: d.tag || undefined, renotify: !!d.tag, data: { url: d.url || './' },
  }));
});

// الضغط على الإشعار يفتح التطبيق
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => {
    const c = l.find(x => x.url.startsWith(self.registration.scope));
    if (c) { c.focus(); return c.navigate ? c.navigate(url).catch(() => {}) : undefined; }
    return self.clients.openWindow(url);
  }));
});
