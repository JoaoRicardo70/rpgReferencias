import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it, expect, vi } from 'vitest';

const fonte = readFileSync(resolve(process.cwd(), 'public/sw-notificacoes.js'), 'utf8');

async function tocar(data, janelas) {
    const ouvintes = {};
    const self = { addEventListener: (t, f) => { ouvintes[t] = f; }, clients: { matchAll: vi.fn(async () => janelas), openWindow: vi.fn(async () => {}) } };
    new Function('self', fonte)(self);
    let espera;
    ouvintes.notificationclick({ notification: { close: vi.fn(), data }, waitUntil: (p) => { espera = p; } });
    await espera;
    return self;
}
const janela = () => ({ focus: vi.fn(async () => {}), postMessage: vi.fn() });

describe('sw-notificacoes: toque no aviso', () => {
    it('com o app aberto, foca e posta o endereço', async () => {
        const j = janela();
        const self = await tocar({ url: '/?voltei=1' }, [j]);
        expect(j.focus).toHaveBeenCalled();
        expect(j.postMessage).toHaveBeenCalledWith({ tipo: 'rpg-abrir-sexta', url: '/?voltei=1' });
        expect(self.clients.openWindow).not.toHaveBeenCalled();
    });
    it('sem url, posta o padrão da Sexta', async () => {
        const j = janela();
        await tocar(undefined, [j]);
        expect(j.postMessage).toHaveBeenCalledWith({ tipo: 'rpg-abrir-sexta', url: '/?sexta=1' });
    });
    it('com o app fechado, abre no endereço do aviso', async () => {
        const self = await tocar({ url: '/?voltei=1' }, []);
        expect(self.clients.openWindow).toHaveBeenCalledWith('/?voltei=1');
    });
});
