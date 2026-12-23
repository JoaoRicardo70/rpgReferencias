import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

let app; let parar;
beforeEach(async () => {
    vi.resetModules();
    app = await import('./instalarApp');
    parar = app.iniciarCapturaInstalacao();
});
afterEach(() => parar());

const oferecer = (outcome = 'accepted', prompt = vi.fn().mockResolvedValue()) => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    e.prompt = prompt;
    e.userChoice = Promise.resolve(outcome ? { outcome } : undefined);
    window.dispatchEvent(e);
    return e;
};

describe('instalarApp', () => {
    it('sem aviso: indisponivel', async () => {
        expect(app.podeInstalar()).toBe(false);
        expect(await app.pedirInstalacao()).toBe('indisponivel');
    });
    it('captura o beforeinstallprompt (preventDefault) e avisa os ouvintes', () => {
        const fn = vi.fn(); app.assinarInstalacao(fn);
        const e = oferecer();
        expect(e.defaultPrevented).toBe(true);
        expect(app.podeInstalar()).toBe(true);
        expect(fn).toHaveBeenCalledTimes(1);
    });
    it.each(['accepted', 'dismissed'])('resultado %s, e o aviso so vale uma vez', async (o) => {
        const e = oferecer(o);
        expect(await app.pedirInstalacao()).toBe(o);
        expect(e.prompt).toHaveBeenCalledTimes(1);
        expect(app.podeInstalar()).toBe(false);
        expect(await app.pedirInstalacao()).toBe('indisponivel');
    });
    it('userChoice vazio = dismissed; prompt que falha = indisponivel', async () => {
        oferecer(null);
        expect(await app.pedirInstalacao()).toBe('dismissed');
        oferecer('accepted', vi.fn().mockRejectedValue(new Error('x')));
        expect(await app.pedirInstalacao()).toBe('indisponivel');
    });
    it('appinstalled limpa o aviso e marca instalado', () => {
        const fn = vi.fn(); app.assinarInstalacao(fn);
        oferecer();
        expect(app.acabouDeInstalar()).toBe(false);
        window.dispatchEvent(new Event('appinstalled'));
        expect(app.acabouDeInstalar()).toBe(true);
        expect(app.podeInstalar()).toBe(false);
        expect(fn).toHaveBeenCalledTimes(2);
    });
    it('cancelar assinatura e parar a captura; ouvinte com erro nao derruba os outros', () => {
        const fn = vi.fn(); const sair = app.assinarInstalacao(fn);
        app.assinarInstalacao(() => { throw new Error('x'); });
        const outro = vi.fn(); app.assinarInstalacao(outro);
        sair();
        oferecer();
        expect(fn).not.toHaveBeenCalled();
        expect(outro).toHaveBeenCalled();
        parar(); outro.mockClear();
        window.dispatchEvent(new Event('appinstalled'));
        expect(outro).not.toHaveBeenCalled();
    });
});
