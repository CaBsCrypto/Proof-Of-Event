self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'PoW Pass · Actualización de evento',
    body: 'Un asistente completó sus tareas y está listo para revisión o entrega de merch.',
    tag: 'powpass-admin-alert',
    data: {
      targetTab: 'stand',
    },
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        ...payload,
        ...parsed,
        data: {
          ...payload.data,
          ...(parsed.data || {}),
        },
      };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/powpass-icon.svg',
      badge: '/powpass-icon.svg',
      tag: payload.tag,
      renotify: true,
      requireInteraction: Boolean(payload.requireInteraction),
      data: payload.data,
      actions: Array.isArray(payload.actions) ? payload.actions : undefined,
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const action = event.action || data.defaultAction || 'open';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        const message = {
          type: 'POWPASS_PUSH_ACTION',
          action,
          eventId: data.eventId || null,
          submissionId: data.submissionId || null,
          passCode: data.passCode || null,
          targetTab:
            action === 'open_stand'
              ? 'stand'
              : action === 'inspect'
                ? 'submissions'
                : data.targetTab || 'stand',
        };

        for (const client of clientList) {
          if ('focus' in client) {
            client.postMessage(message);
            return client.focus();
          }
        }

        if (self.clients.openWindow) {
          return self.clients.openWindow('/');
        }
        return undefined;
      })
  );
});
