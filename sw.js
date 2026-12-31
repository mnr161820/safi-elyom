/* حاسبة صافي اليوم — Service Worker
   عند إصدار نسخة جديدة: غيّر VERSION هنا، وAPP_VERSION في
   shift-net-calculator.html، وversion في version.json (نفس الرقم في التلاتة). */
const VERSION = '1.0.2';
const CACHE = 'shift-net-v' + VERSION;
const CORE = [
  './shift-net-calculator.html',
  './index.html',
  './icon.svg',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(CORE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // طلبات خارج الموقع (Firebase Auth/Firestore وخطوط جوجل) تعدي
  // من غير تدخل: تخزينها في الكاش ممكن يكسر المزامنة أو يقدّم
  // ردود قديمة.
  if (url.origin !== self.location.origin) return;

  // فحص التحديث والمانيفست لازم ييجوا من الشبكة دايمًا، مش من الكاش
  // (المانيفست من الكاش كان بيخلي كروم يشوف ألوان التثبيت القديمة الزرقا)
  if (url.pathname.endsWith('/version.json') || url.pathname.endsWith('/sw.js') || url.pathname.endsWith('/manifest.webmanifest')) {
    event.respondWith(fetch(req, { cache: 'no-store' }));
    return;
  }

  // الصفحة نفسها: الشبكة الأول عشان التحديث يوصل، والكاش للأوفلاين
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then(res => {
          // نخزن نسخة الأبلكيشن بس؛ صفحة التحويل index.html
          // ما تتخزنش مكانها عشان الأوفلاين ما يلفش في تحويل.
          if (url.pathname.endsWith('/shift-net-calculator.html')) {
            const copy = res.clone();
            caches.open(CACHE).then(cache => cache.put('./shift-net-calculator.html', copy));
          }
          return res;
        })
        .catch(() => caches.match('./shift-net-calculator.html'))
    );
    return;
  }

  // باقي الملفات (أيقونات، خطوط): الكاش الأول، وتحديث في الخلفية
  event.respondWith(
    caches.match(req).then(cached => {
      const network = fetch(req)
        .then(res => {
          if (res && (res.ok || res.type === 'opaque')) {
            const copy = res.clone();
            caches.open(CACHE).then(cache => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});

/* الضغط على إشعار التحديث يفتح الأبلكيشن، وفحص التحديث عند الدخول
   هيعرض شاشة التحديث لو النسخة الأحدث لسه موجودة. */
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) { if ('focus' in c) return c.focus(); }
      if (clients.openWindow) return clients.openWindow('./shift-net-calculator.html');
    })
  );
});
