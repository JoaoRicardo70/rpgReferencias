import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

let fila; // falas enviadas ao speak
let cancelar;
function instalar() {
    fila = [];
    cancelar = vi.fn();
    window.speechSynthesis = { speak: vi.fn((u) => { fila.push(u); }), cancel: cancelar, getVoices: () => [] };
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
}
let mod;
const carregar = async () => { vi.resetModules(); mod = await import('./falaSexta.js'); };
const acabar = (i = 0) => fila[i].onend();

beforeEach(async () => { localStorage.clear(); instalar(); await carregar(); });
afterEach(() => { delete window.speechSynthesis; delete window.SpeechSynthesisUtterance; });

describe('falaSexta - basico', () => {
    it('temVoz reflete o navegador', async () => {
        expect(mod.temVoz()).toBe(true);
        delete window.speechSynthesis;
        expect(mod.temVoz()).toBe(false);
    });
    it('falar divide em frases, aplica velocidade e volume', () => {
        expect(mod.falar('Um. Dois. Tres.')).toBe(true);
        expect(fila.map(u => u.text)).toEqual(['Um.', 'Dois.', 'Tres.']);
        expect(fila[0].rate).toBe(1.2);
        expect(fila[0].volume).toBe(1);
        expect(mod.estaFalando()).toBe(true);
    });
    it('usa a velocidade das configuracoes', async () => {
        localStorage.setItem('rpg_config', JSON.stringify({ velocidadeSexta: 150 }));
        mod.falar('Oi.');
        expect(fila[0].rate).toBe(1.5);
    });
    it('fim avisado so quando a fila esvazia', () => {
        const fn = vi.fn(); mod.assinarFimDaFala(fn);
        mod.falar('Um. Dois.');
        acabar(0);
        expect(fn).not.toHaveBeenCalledWith('fim'); // só 'inicio' até aqui
        expect(mod.estaFalando()).toBe(true);
        acabar(1);
        expect(fn).toHaveBeenCalledWith('fim');
        expect(mod.estaFalando()).toBe(false);
    });
    it('avisa inicio uma vez quando a fila sai do vazio', () => {
        const fn = vi.fn(); mod.assinarFimDaFala(fn);
        mod.falar('Um. Dois.');
        expect(fn.mock.calls.filter(c => c[0] === 'inicio')).toHaveLength(1);
        expect(mod.estaFalando()).toBe(true);
    });
    it('onerror tambem conta como fim da frase', () => {
        const fn = vi.fn(); mod.assinarFimDaFala(fn);
        mod.falar('Um.');
        fila[0].onerror();
        expect(fn).toHaveBeenCalledWith('fim');
    });
    it('falar com texto vazio avisa fim na hora e devolve false', () => {
        const fn = vi.fn(); mod.assinarFimDaFala(fn);
        expect(mod.falar('')).toBe(false);
        expect(fn).toHaveBeenCalledWith('fim');
        expect(fila).toHaveLength(0);
    });
    it('sem speechSynthesis: fim imediato, sem quebrar', async () => {
        delete window.speechSynthesis;
        const fn = vi.fn(); mod.assinarFimDaFala(fn);
        expect(mod.falar('Oi.')).toBe(false);
        expect(fn).toHaveBeenCalledWith('fim');
        expect(() => mod.pararVoz()).not.toThrow();
        const g = mod.comecarFalaGradual();
        g.acrescentar('A. B. ');
        g.terminar('A. B. C.');
        expect(fn.mock.calls.filter(c => c[0] === 'fim').length).toBeGreaterThanOrEqual(2);
    });
    it('cancela subscricao', () => {
        const fn = vi.fn(); const off = mod.assinarFimDaFala(fn); off();
        mod.falar(''); expect(fn).not.toHaveBeenCalled();
    });
    it('ouvinte que lanca nao derruba os outros', () => {
        mod.assinarFimDaFala(() => { throw new Error('x'); });
        const ok = vi.fn(); mod.assinarFimDaFala(ok);
        mod.falar('Um.'); acabar(0);
        expect(ok).toHaveBeenCalledWith('fim');
    });
    it('speak que lanca conta a frase como acabada', () => {
        window.speechSynthesis.speak = vi.fn(() => { throw new Error('x'); });
        const fn = vi.fn(); mod.assinarFimDaFala(fn);
        mod.falar('Um.');
        expect(fn).toHaveBeenCalledWith('fim');
        expect(mod.estaFalando()).toBe(false);
    });
});

describe('falaSexta - pararVoz', () => {
    it('cancela, zera e avisa "parada" se estava falando', () => {
        const fn = vi.fn(); mod.assinarFimDaFala(fn);
        mod.falar('Um. Dois.');
        mod.pararVoz();
        expect(cancelar).toHaveBeenCalled();
        expect(fn).toHaveBeenCalledWith('parada');
        expect(mod.estaFalando()).toBe(false);
    });
    it('nao avisa se nao estava falando', () => {
        const fn = vi.fn(); mod.assinarFimDaFala(fn);
        mod.pararVoz();
        expect(fn).not.toHaveBeenCalled();
    });
    it('onend de fala velha (apos parar) e ignorado', () => {
        const fn = vi.fn(); mod.assinarFimDaFala(fn);
        mod.falar('Um. Dois.');
        const velhas = [...fila];
        mod.pararVoz(); fn.mockClear();
        mod.falar('Nova.');
        velhas.forEach(u => u.onend());
        expect(fn).not.toHaveBeenCalledWith('fim');
        expect(mod.estaFalando()).toBe(true);
        fila.at(-1).onend();
        expect(fn).toHaveBeenCalledWith('fim');
    });
    it('falar de novo cala a anterior', () => {
        mod.falar('Um.'); const antes = cancelar.mock.calls.length;
        mod.falar('Dois.');
        expect(cancelar.mock.calls.length).toBeGreaterThan(antes);
    });
    it('cancel que lanca nao quebra', () => {
        window.speechSynthesis.cancel = () => { throw new Error('x'); };
        expect(() => mod.pararVoz()).not.toThrow();
    });
});

describe('falaSexta - fala gradual', () => {
    it('fala frase completa assim que chega, antes do final', () => {
        const g = mod.comecarFalaGradual();
        g.acrescentar('Primeira frase. Segunda ain');
        expect(fila.map(u => u.text)).toEqual(['Primeira frase.']);
        g.acrescentar('Primeira frase. Segunda ainda. Terc');
        expect(fila.map(u => u.text)).toEqual(['Primeira frase.', 'Segunda ainda.']);
    });
    it('terminar fala o resto sem repetir', () => {
        const g = mod.comecarFalaGradual();
        g.acrescentar('Um. Dois ai');
        g.terminar('Um. Dois ainda termina.');
        expect(fila.map(u => u.text)).toEqual(['Um.', 'Dois ainda termina.']);
    });
    it('fim so depois que tudo foi falado, mesmo apos terminar()', () => {
        const fn = vi.fn(); mod.assinarFimDaFala(fn);
        const g = mod.comecarFalaGradual();
        g.acrescentar('Um. Dois');
        g.terminar('Um. Dois.');
        expect(fn).not.toHaveBeenCalledWith('fim');
        acabar(0); expect(fn).not.toHaveBeenCalledWith('fim');
        acabar(1); expect(fn).toHaveBeenCalledWith('fim');
    });
    it('terminar sem nada para falar avisa fim na hora', () => {
        const fn = vi.fn(); mod.assinarFimDaFala(fn);
        const g = mod.comecarFalaGradual();
        g.terminar('');
        expect(fn).toHaveBeenCalledWith('fim');
    });
    it('terminar("") apos frases ja faladas nao avisa fim antes delas acabarem', () => {
        const fn = vi.fn(); mod.assinarFimDaFala(fn);
        const g = mod.comecarFalaGradual();
        g.acrescentar('Um. Dois');
        g.terminar('');
        expect(fn).not.toHaveBeenCalledWith('fim');
        acabar(0);
        expect(fn).toHaveBeenCalledWith('fim');
    });
    it('acrescentar depois de terminar e ignorado; terminar duas vezes idem', () => {
        const g = mod.comecarFalaGradual();
        g.terminar('Um.');
        g.acrescentar('Um. Dois. Tres. ');
        g.terminar('Quatro.');
        expect(fila.map(u => u.text)).toEqual(['Um.']);
    });
    it('pararVoz invalida o falador: nada mais e falado', () => {
        const g = mod.comecarFalaGradual();
        g.acrescentar('Um. Dois');
        mod.pararVoz();
        const n = fila.length;
        g.acrescentar('Um. Dois. Tres. ');
        g.terminar('Um. Dois. Tres. Quatro.');
        expect(fila).toHaveLength(n);
    });
    it('novo comecarFalaGradual cala o anterior', () => {
        const g1 = mod.comecarFalaGradual();
        g1.acrescentar('Velho. x');
        const g2 = mod.comecarFalaGradual();
        g1.acrescentar('Velho. Mais. y');
        expect(fila.map(u => u.text)).toEqual(['Velho.']);
        g2.acrescentar('Novo. z');
        expect(fila.at(-1).text).toBe('Novo.');
    });
    it('nova rodada de ferramentas (parcial recomeca) fala do zero', () => {
        const g = mod.comecarFalaGradual();
        g.acrescentar('Vou olhar a ficha. Aguarde');
        g.acrescentar('Achei. Pronto. ');
        expect(fila.map(u => u.text)).toEqual(['Vou olhar a ficha.', 'Achei.', 'Pronto.']);
    });
});
