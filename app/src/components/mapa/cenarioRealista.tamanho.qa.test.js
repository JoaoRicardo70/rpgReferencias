import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { desenharRealista, PX_REAL } from './cenarioRealista';
import { desenharCenarioDescrito } from './cenarioCanvas';
import { BIOMAS, descreverCenario } from '../../core/cenariosGerados';

// jsdom não tem canvas: um contexto 2D falso que grava as chamadas. Pega ReferenceError/TypeError dentro dos desenhos (ex.: OBJ.cristal).

let gravacao;
function criarCtxFalso() {
    const alvo = { shadowBlur: 0, globalCompositeOperation: 'source-over', fillStyle: '', strokeStyle: '', globalAlpha: 1, filter: 'none', lineWidth: 1, font: '', shadowColor: '' };
    const grad = () => ({ addColorStop: vi.fn() });
    const especiais = {
        createLinearGradient: grad, createRadialGradient: grad, createConicGradient: grad,
        createPattern: () => ({ setTransform: vi.fn() }),
        getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }),
        createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h }),
        measureText: () => ({ width: 10 }),
        isPointInPath: () => false,
    };
    const pilha = [];
    const ESTADO = ['shadowBlur', 'globalCompositeOperation', 'fillStyle', 'strokeStyle', 'globalAlpha', 'filter', 'lineWidth', 'font', 'shadowColor'];
    return new Proxy(alvo, {
        get(t, p) {
            if (p === 'save') return () => { gravacao.chamadas.push('save'); pilha.push(Object.fromEntries(ESTADO.map(k => [k, t[k]]))); };
            if (p === 'restore') return () => { gravacao.chamadas.push('restore'); const e = pilha.pop(); if (e) Object.assign(t, e); };
            if (p in t) return t[p];
            if (p in especiais) return (...a) => { gravacao.chamadas.push(String(p)); return especiais[p](...a); };
            return (...a) => {
                const nome = String(p);
                gravacao.chamadas.push(nome);
                if (nome === 'fill' || nome === 'fillRect' || nome === 'arc') gravacao.preenchimentos.push({ nome, blur: t.shadowBlur, modo: t.globalCompositeOperation });
                if (nome === 'drawImage') gravacao.drawImage++;
            };
        },
        set(t, p, v) { t[p] = v; return true; },
    });
}

let getContextOriginal;
beforeAll(() => {
    getContextOriginal = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function () { return this.__ctx || (this.__ctx = criarCtxFalso()); };
});
afterAll(() => { HTMLCanvasElement.prototype.getContext = getContextOriginal; });

const novoGravacao = () => { gravacao = { chamadas: [], preenchimentos: [], drawImage: 0 }; };

describe('cenário realista/simples com contexto 2D falso, todos os biomas e tamanhos', () => {
    const casos = [];
    BIOMAS.forEach(({ id }) => [30, 60].forEach(t => ['elaborado', 'simples'].forEach(det => casos.push([id, t, det]))));

    it.each(casos)('%s %i %s: desenha sem lançar, devolve true e dimensiona o canvas', (bioma, tamanho, detalhe) => {
        novoGravacao();
        const d = descreverCenario({ bioma, semente: 11, detalhe, tamanho });
        expect(d.tamanho).toBe(tamanho);
        const canvas = document.createElement('canvas');
        let r;
        expect(() => { r = desenharCenarioDescrito(canvas, d); }).not.toThrow();
        expect(r).toBe(true);
        const px = detalhe === 'elaborado' ? PX_REAL : 32; // simples: PX_CELULA = 32
        expect(canvas.width).toBe(tamanho * px);
        expect(canvas.height).toBe(tamanho * px);
        expect(gravacao.chamadas.length).toBeGreaterThan(0);
    }, 60000);

    it('desenharRealista direto: 48 px por casa (1440 em 30, 2880 em 60) e semVinheta funciona', () => {
        expect(PX_REAL).toBe(48);
        [30, 60].forEach((tamanho) => {
            novoGravacao();
            const d = descreverCenario({ bioma: 'floresta', semente: 3, detalhe: 'elaborado', tamanho });
            const canvas = document.createElement('canvas');
            expect(desenharRealista(canvas, d)).toBe(true);
            expect(canvas.width).toBe(tamanho === 30 ? 1440 : 2880);
            const c2 = document.createElement('canvas');
            expect(desenharRealista(c2, d, { semVinheta: true })).toBe(true);
            expect(c2.width).toBe(canvas.width);
        });
    }, 60000);

    it('sem tamanho na descrição cai em 30 (cena antiga)', () => {
        novoGravacao();
        const d = descreverCenario({ bioma: 'neve', semente: 5, detalhe: 'elaborado' });
        const canvas = document.createElement('canvas');
        expect(desenharRealista(canvas, { ...d, tamanho: undefined })).toBe(true);
        expect(canvas.width).toBe(1440);
    }, 60000);
});

describe('brilho por carimbo (pontoQueBrilha) em vulcânico e caverna', () => {
    it.each(['vulcanico', 'caverna'])('%s: ctx principal sem fill com shadowBlur>0 em "lighter"', (bioma) => {
        novoGravacao();
        const d = descreverCenario({ bioma, semente: 21, detalhe: 'elaborado', tamanho: 30 });
        const canvas = document.createElement('canvas');
        const ctxPrincipal = canvas.getContext('2d');
        const vistos = [];
        const proxy = new Proxy(ctxPrincipal, {
            get(t, p) {
                const v = t[p];
                if (p === 'fill' || p === 'fillRect' || p === 'stroke') return (...a) => { vistos.push({ nome: p, blur: t.shadowBlur, modo: t.globalCompositeOperation }); return v(...a); };
                if (p === 'drawImage') return (...a) => { vistos.push({ nome: 'drawImage', origem: a[0] }); return v(...a); };
                return v;
            },
            set(t, p, val) { t[p] = val; return true; },
        });
        canvas.getContext = () => proxy;
        expect(desenharRealista(canvas, d)).toBe(true);
        expect(vistos.filter(v => v.nome === 'drawImage').length).toBeGreaterThan(0);
        expect(vistos.filter(v => v.blur > 0 && v.modo === 'lighter')).toEqual([]);
    }, 60000);
});
