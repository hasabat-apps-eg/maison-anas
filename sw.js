// Service worker لإشعارات المتجر: بيستقبل الإشعار ويفتحه على لوحة التحكم
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { body: event.data ? event.data.text() : '' }; }
  const title = d.title || 'طلب جديد';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: d.body || '',
      icon: './assets/img/favicon-192.png',
      badge: './assets/img/favicon-48.png',
      dir: 'rtl',
      lang: 'ar',
      tag: d.tag || undefined,
      data: { url: d.url || './admin.html' },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || './admin.html';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url.indexOf('admin.html') !== -1) return c.focus();
      }
      return self.clients.openWindow(url);
    })
  );
});
