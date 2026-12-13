import { describe, it, expect, vi, afterEach } from 'vitest';
import { desenharCenario, desenharCenarioDescrito } from './cenarioCanvas';
import { desenharRealista } from './cenarioRealista';
import { descreverCenario } from '../../core/cenariosGerados';

// Contexto 2D falso: registra as chamadas; gradientes e imagens têm o mínimo para o desenho rodar.
function ctxFalso() {
    const chamadas = [];
    const grad = () => ({ addColorStop: () => {} });
    const alvo = {
        canvas: null,
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
        getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
        measureText: () => ({ width: 10 }),
        createPattern: () => ({}),
    };
    const ctx = new Proxy(alvo, {
        get(t, k) {
            if (k in t) return t[k];
            if (k === 'createRadialGradient' || k === 'createLinearGradient') return () => { chamadas.push(k); return grad(); };
            return () => { chamadas.push(k); };
        },
        set(t, k, v) { t[k] = v; return true; },
    });
    return { ctx, chamadas };
}
const canvasFalso = () => { const { ctx, chamadas } = ctxFalso(); const c = { width: 0, height: 0, getContext: () => ctx }; ctx.canvas = c; return { canvas: c, chamadas }; };
const radiais = (chamadas) => chamadas.filter(c => c === 'createRadialGradient').length;

afterEach(() => vi.restoreAllMocks());
const emular = () => {
    const real = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag) => (tag === 'canvas' ? canvasFalso().canvas : real(tag)));
};
const F_ELAB = { bioma: 'planicie', semente: 3, detalhe: 'elaborado' };
const F_SIMP = { bioma: 'planicie', semente: 3, detalhe: 'simples' };

describe('desenharCenarioDescrito / semVinheta', () => {
    it('descrição nula ou canvas sem contexto -> false', () => {
        expect(desenharCenarioDescrito(canvasFalso().canvas, null)).toBe(false);
        expect(desenharCenarioDescrito({ getContext: () => null }, descreverCenario(F_ELAB))).toBe(false);
        expect(desenharCenarioDescrito(null, descreverCenario(F_ELAB))).toBe(false);
    });
    it('desenharCenario(canvas, fundo) == desenharCenarioDescrito com a mesma descrição (mesmas chamadas)', () => {
        emular();
        [F_SIMP, F_ELAB].forEach((f) => {
            const a = canvasFalso(); const b = canvasFalso();
            expect(desenharCenario(a.canvas, f)).toBe(true);
            expect(desenharCenarioDescrito(b.canvas, descreverCenario(f))).toBe(true);
            expect(b.chamadas).toEqual(a.chamadas);
            expect(b.canvas.width).toBe(a.canvas.width);
        });
        expect(desenharCenario(canvasFalso().canvas, { bioma: 'lua' })).toBe(false);
    });
    it('padrão (2D): a vinheta radial é desenhada; semVinheta: uma a menos (nível realista)', () => {
        emular();
        const d = descreverCenario(F_ELAB);
        expect(d.realista).toBe(true);
        const padrao = canvasFalso(); const sem = canvasFalso(); const explicito = canvasFalso();
        expect(desenharCenarioDescrito(padrao.canvas, d)).toBe(true);
        expect(desenharCenarioDescrito(explicito.canvas, d, { semVinheta: false })).toBe(true);
        expect(desenharCenarioDescrito(sem.canvas, d, { semVinheta: true })).toBe(true);
        expect(explicito.chamadas).toEqual(padrao.chamadas);
        expect(radiais(sem.chamadas)).toBe(radiais(padrao.chamadas) - 1);
        expect(sem.canvas.width).toBe(padrao.canvas.width); // mesmo tamanho
    });
    it('desenharRealista direto: default igual a {semVinheta:false}; semVinheta tira só o gradiente final', () => {
        emular();
        const d = descreverCenario(F_ELAB);
        const a = canvasFalso(); const b = canvasFalso(); const c = canvasFalso();
        desenharRealista(a.canvas, d); desenharRealista(b.canvas, d, { semVinheta: false }); desenharRealista(c.canvas, d, { semVinheta: true });
        expect(b.chamadas).toEqual(a.chamadas);
        expect(radiais(c.chamadas)).toBe(radiais(a.chamadas) - 1);
        expect(c.chamadas.length).toBe(a.chamadas.length - 2); // createRadialGradient + fillRect da vinheta (o fillStyle é atribuição)
    });
    it('nível simples elaborado=false não tem vinheta de qualquer jeito; semVinheta não muda nada', () => {
        emular();
        const d = descreverCenario(F_SIMP);
        const a = canvasFalso(); const b = canvasFalso();
        desenharCenarioDescrito(a.canvas, d); desenharCenarioDescrito(b.canvas, d, { semVinheta: true });
        expect(radiais(b.chamadas)).toBeLessThanOrEqual(radiais(a.chamadas));
    });
    it('opções ausentes/nulas não quebram', () => {
        emular();
        const d = descreverCenario(F_ELAB);
        expect(desenharCenarioDescrito(canvasFalso().canvas, d, undefined)).toBe(true);
        expect(desenharCenarioDescrito(canvasFalso().canvas, d, {})).toBe(true);
    });
});
