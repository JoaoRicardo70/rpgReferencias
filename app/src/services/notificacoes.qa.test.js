import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { notificar, pedirPermissaoNotificacao, permissaoNotificacao, notificacoesSuportadas } from './notificacoes';
import { salvarConfig, restaurarConfig } from '../core/configuracoes';

let criadas;
let permissao;
class FakeNotification {
    static get permission() { return permissao; }
    static requestPermission = vi.fn();
    constructor(titulo, opcoes) { this.titulo = titulo; this.opcoes = opcoes; this.close = vi.fn(); criadas.push(this); }
}
const comSW = (ready) => Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready } });
const visibilidade = (v) => vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(v);

beforeEach(() => {
    criadas = []; permissao = 'granted';
    FakeNotification.requestPermission.mockReset();
    localStorage.clear(); restaurarConfig();
    window.Notification = FakeNotification;
});
afterEach(() => { delete window.Notification; delete navigator.serviceWorker; vi.restoreAllMocks(); vi.useRealTimers(); });

describe('permissao', () => {
    it('sem window.Notification: unsupported e notificar false', async () => {
        delete window.Notification;
        visibilidade('hidden');
        expect(notificacoesSuportadas()).toBe(false);
        expect(permissaoNotificacao()).toBe('unsupported');
        expect(await pedirPermissaoNotificacao()).toBe('unsupported');
        expect(await notificar({ titulo: 't' })).toBe(false);
        expect(await notificar({ titulo: 't', forcar: true })).toBe(false);
    });
    it('devolve o resultado do requestPermission; se lancar, a permissao atual', async () => {
        FakeNotification.requestPermission.mockResolvedValueOnce('denied');
        expect(await pedirPermissaoNotificacao()).toBe('denied');
        permissao = 'default';
        FakeNotification.requestPermission.mockRejectedValueOnce(new Error('x'));
        expect(await pedirPermissaoNotificacao()).toBe('default');
    });
});

describe('notificar', () => {
    it.each(['default', 'denied'])('permissao %s: false, mesmo com forcar', async (p) => {
        permissao = p; visibilidade('hidden');
        const show = vi.fn(); comSW(Promise.resolve({ showNotification: show }));
        expect(await notificar({ titulo: 't' })).toBe(false);
        expect(await notificar({ titulo: 't', forcar: true })).toBe(false);
        expect(show).not.toHaveBeenCalled();
        expect(criadas).toHaveLength(0);
    });
    it('app escondido + permitido: showNotification com tag, body e data.url', async () => {
        visibilidade('hidden');
        const show = vi.fn(); comSW(Promise.resolve({ showNotification: show }));
        expect(await notificar({ titulo: 'Oi', corpo: 'corpo', tag: 'recado-1', preferencia: 'notificarRecados' })).toBe(true);
        expect(show).toHaveBeenCalledWith('Oi', expect.objectContaining({ tag: 'recado-1', body: 'corpo', data: { url: '/?sexta=1' } }));
        expect(criadas).toHaveLength(0);
    });
    it('app visivel: nao mostra, a nao ser com forcar', async () => {
        visibilidade('visible');
        const show = vi.fn(); comSW(Promise.resolve({ showNotification: show }));
        expect(await notificar({ titulo: 't' })).toBe(false);
        expect(show).not.toHaveBeenCalled();
        expect(await notificar({ titulo: 't', forcar: true })).toBe(true);
        expect(show).toHaveBeenCalledTimes(1);
    });
    it('preferencia desligada bloqueia so aquela; forcar ignora', async () => {
        visibilidade('hidden');
        const show = vi.fn(); comSW(Promise.resolve({ showNotification: show }));
        salvarConfig({ notificarSexta: false });
        expect(await notificar({ titulo: 't', preferencia: 'notificarSexta' })).toBe(false);
        expect(show).not.toHaveBeenCalled();
        expect(await notificar({ titulo: 't', preferencia: 'notificarRecados' })).toBe(true);
        expect(await notificar({ titulo: 't', preferencia: 'notificarSexta', forcar: true })).toBe(true);
    });
    it('service worker que nunca fica pronto: cai na Notification simples apos 3s', async () => {
        vi.useFakeTimers();
        visibilidade('hidden');
        comSW(new Promise(() => {}));
        const p = notificar({ titulo: 'T', corpo: 'c', tag: 'x' });
        await vi.advanceTimersByTimeAsync(2999);
        expect(criadas).toHaveLength(0);
        await vi.advanceTimersByTimeAsync(1);
        expect(await p).toBe(true);
        expect(criadas[0].titulo).toBe('T');
        const foco = vi.spyOn(window, 'focus').mockImplementation(() => {});
        criadas[0].onclick();
        expect(foco).toHaveBeenCalled();
        expect(criadas[0].close).toHaveBeenCalled();
    });
    it('sem serviceWorker: Notification direta', async () => {
        visibilidade('hidden');
        expect(await notificar({ titulo: 'T' })).toBe(true);
        expect(criadas).toHaveLength(1);
    });
    it('nunca lanca: showNotification rejeitando devolve false', async () => {
        visibilidade('hidden');
        comSW(Promise.resolve({ showNotification: () => Promise.reject(new Error('x')) }));
        await expect(notificar({ titulo: 't' })).resolves.toBe(false);
    });
});
