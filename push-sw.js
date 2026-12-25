/**
 * 推播通知的 service worker（src/services/push.js 註冊，範圍是整個網站）。
 * 收到 Firebase Cloud Messaging 的推播就顯示通知；點通知會打開（或切回）網站。
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { notification: { body: event.data ? event.data.text() : '' } };
  }
  const notification = payload.notification || {};
  const data = payload.data || {};
  const link = (payload.fcmOptions && payload.fcmOptions.link) || data.link || self.registration.scope;

  event.waitUntil(self.registration.showNotification(notification.title || data.title || '崇德心靈種子', {
    body: notification.body || data.body || '',
    icon: notification.icon || `${self.registration.scope}newlogo_icon.ico`,
    data: { link },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = (event.notification.data && event.notification.data.link) || self.registration.scope;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const opened = windows.find((w) => w.url.startsWith(self.registration.scope));
    if (opened) return opened.focus();
    return self.clients.openWindow(link);
  })());
});
