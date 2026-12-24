import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { notificar } from './notificacoes';

let show;
beforeEach(() => {
    show = vi.fn(async () => {});
    window.Notification = class { static get permission() { return 'granted'; } };
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve({ showNotification: show }) } });
});
afterEach(() => { delete window.Notification; delete navigator.serviceWorker; });

const opcoes = () => show.mock.calls[0][1];

describe('notificar: url e vibrar', () => {
    it('o endereço padrão continua sendo a Sexta, sem vibrate', async () => {
        expect(await notificar({ titulo: 't', forcar: true })).toBe(true);
        expect(opcoes().data).toEqual({ url: '/?sexta=1' });
        expect('vibrate' in opcoes()).toBe(false);
    });
    it('url vai para data.url e o array de vibrar vira vibrate', async () => {
        await notificar({ titulo: 't', forcar: true, url: '/?voltei=1', vibrar: [200, 100, 200] });
        expect(show.mock.calls[0][0]).toBe('t');
        expect(opcoes().data).toEqual({ url: '/?voltei=1' });
        expect(opcoes().vibrate).toEqual([200, 100, 200]);
    });
    it.each([[null], [200], ['200'], [true], [{}]])('vibrar que não é array (%j) é ignorado', async (vibrar) => {
        await notificar({ titulo: 't', forcar: true, vibrar });
        expect('vibrate' in opcoes()).toBe(false);
    });
});
