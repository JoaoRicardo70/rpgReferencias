/* 🔔 Notificações do app (importado pelo service worker gerado pelo vite-plugin-pwa: vite.config.js > workbox.importScripts).
   Tocar numa notificação traz o app para a frente (ou abre) e pede para abrir a Sexta-Feira (ou, no aviso do modo ausente, avisa que você voltou).
   O "push" já fica pronto para quando houver um carteiro de notificações com o app fechado. */

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const destino = (event.notification.data && event.notification.data.url) || '/?sexta=1';
    event.waitUntil((async () => {
        const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        for (const janela of janelas) {
            if ('focus' in janela) {
                await janela.focus();
                janela.postMessage({ tipo: 'rpg-abrir-sexta', url: destino }); // o app decide pelo endereço: Sexta, ou "voltei" do modo ausente
                return;
            }
        }
        if (self.clients.openWindow) await self.clients.openWindow(destino);
    })());
});

self.addEventListener('push', (event) => {
    let dados = {};
    try { dados = event.data ? event.data.json() : {}; } catch (e) { dados = { corpo: event.data ? event.data.text() : '' }; }
    const titulo = dados.titulo || 'Sexta-Feira';
    event.waitUntil(self.registration.showNotification(titulo, {
        body: dados.corpo || '',
        tag: dados.tag || 'rpg',
        icon: '/pwa-192x192.png',
        badge: '/pwa-192x192.png',
        data: { url: dados.url || '/?sexta=1' },
    }));
});
