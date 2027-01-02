import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

let mod;
let cota;
let eventos;
const carregar = async (cfg) => {
    vi.resetModules();
    mod = await import('./falaSexta.js');
    cota = await import('./cotaIA');
    const loja = (await import('../stores/useStore')).default;
    localStorage.setItem('rpg_config', JSON.stringify(cfg));
    loja.setState({ sextaFeiraConfig: { chaveGemini: 'CHAVE' } });
    eventos = [];
    const meus = eventos;
    mod.assinarFimDaFala((e) => meus.push(e));
};
beforeEach(() => {
    localStorage.clear();
    window.AudioContext = function () { this.state = 'running'; this.destination = {}; this.resume = async () => {}; };
    window.speechSynthesis = { speak: vi.fn((u) => setTimeout(() => u.onend?.(), 0)), cancel: vi.fn(), getVoices: () => [] };
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
});
afterEach(() => { vi.unstubAllGlobals(); delete window.AudioContext; delete window.speechSynthesis; delete window.SpeechSynthesisUtterance; });
const fim = () => vi.waitFor(() => expect(eventos).toContain('fim'), { timeout: 3000 });

describe('contador: voz', () => {
    it('cada pedido à voz neural do Gemini conta como voz, mesmo se falhar', async () => {
        await carregar({ vozSexta: 'neural' });
        const f = vi.fn(async () => ({ ok: false, status: 429, json: async () => ({ error: { message: 'q' } }) }));
        vi.stubGlobal('fetch', f);
        mod.falar('Olá.');
        await fim();
        expect(f).toHaveBeenCalled();
        expect(cota.usoDeHoje()).toEqual({ total: f.mock.calls.length, itens: [{ rotulo: '🔊 Voz', n: f.mock.calls.length }] });
        expect(cota.cotaVoltaEm('CHAVE')).toBe(0); // a cota da voz é à parte: não pausa o chat
    });
    it('voz do navegador não conta', async () => {
        await carregar({ vozSexta: 'navegador' });
        const f = vi.fn();
        vi.stubGlobal('fetch', f);
        mod.falar('Olá.');
        await fim();
        expect(f).not.toHaveBeenCalled();
        expect(cota.usoDeHoje().total).toBe(0);
    });
});
