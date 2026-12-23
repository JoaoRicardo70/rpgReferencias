// ==========================================
// 🔔 NOTIFICAÇÕES — mostrar e pedir permissão (regras em core/notificacoes.js).
// A notificação sai pelo service worker do app (vite-plugin-pwa), que também trata o toque (public/sw-notificacoes.js):
// tocar abre o app (ou traz ele para a frente) já com a Sexta-Feira aberta.
// ==========================================
import { deveNotificar } from '../core/notificacoes';
import { lerConfig } from '../core/configuracoes';

export const notificacoesSuportadas = () => typeof window !== 'undefined' && 'Notification' in window;

export function permissaoNotificacao() {
    if (!notificacoesSuportadas()) return 'unsupported';
    return window.Notification.permission || 'default';
}

// Pede a permissão (precisa vir de um clique). Devolve 'granted' | 'denied' | 'default' | 'unsupported'.
export async function pedirPermissaoNotificacao() {
    if (!notificacoesSuportadas()) return 'unsupported';
    try {
        const r = await window.Notification.requestPermission();
        return r || permissaoNotificacao();
    } catch (e) {
        return permissaoNotificacao();
    }
}

const appVisivel = () => typeof document === 'undefined' || document.visibilityState !== 'hidden';

// Mostra uma notificação. `preferencia` = chave em core/configuracoes.js (notificarSexta | notificarRecados); `forcar` ignora
// preferência e visibilidade (botão de teste). Nunca lança: devolve true se mostrou.
export async function notificar({ titulo, corpo = '', tag = 'rpg', preferencia = null, forcar = false } = {}) {
    try {
        const ligada = preferencia ? lerConfig()[preferencia] !== false : true;
        if (!forcar && !deveNotificar({ permissao: permissaoNotificacao(), ligada, visivel: appVisivel(), soEmSegundoPlano: true })) return false;
        if (forcar && permissaoNotificacao() !== 'granted') return false;
        const opcoes = { body: corpo, tag, icon: '/pwa-192x192.png', badge: '/pwa-192x192.png', data: { url: '/?sexta=1' }, renotify: true };
        const sw = typeof navigator !== 'undefined' && navigator.serviceWorker ? await Promise.race([
            navigator.serviceWorker.ready,
            new Promise(res => setTimeout(() => res(null), 3000)),
        ]) : null;
        if (sw && typeof sw.showNotification === 'function') { await sw.showNotification(titulo, opcoes); return true; }
        // Sem service worker (ex.: rodando local): a notificação simples do navegador.
        const n = new window.Notification(titulo, opcoes);
        n.onclick = () => { try { window.focus(); } catch (e) { /* ok */ } n.close(); };
        return true;
    } catch (e) {
        return false;
    }
}
