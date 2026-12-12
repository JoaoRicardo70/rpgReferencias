import { describe, it, expect } from 'vitest';
import { BIOMAS, terrenoEm } from './cenariosGerados';
import { ambienteDaCena, limitesDaCamera, limitarAlvo, brilhoDoArredor, corDoArredor, MARGEM_ARREDORES, PX_POR_CASA_ARREDORES } from './arredores3D';

const HEX = /^#[0-9a-f]{6}$/i;
const fundo = (bioma, semente = 7, detalhe = 'simples') => ({ bioma, semente, detalhe });

describe('ambienteDaCena', () => {
    const padrao = ambienteDaCena(null);
    it.each(BIOMAS.map((b) => b.id))('bioma %s tem paleta propria e valida', (id) => {
        const a = ambienteDaCena({ fundo: fundo(id) });
        for (const k of ['ceuTopo', 'horizonte', 'sol', 'luzCeu', 'luzChao']) expect(a[k]).toMatch(HEX);
        expect(a.forcaSol).toBeGreaterThan(0);
        expect(a.forcaAmbiente).toBeGreaterThan(0);
        expect(a).not.toBe(padrao);
    });
    it('fundo invalido/ausente/imagem enviada -> padrao', () => {
        for (const c of [undefined, null, {}, { fundo: null }, { fundo: { bioma: 'inexistente' } }, { fundo: 'x' }, { img: 'data:image/png;base64,AA' }])
            expect(ambienteDaCena(c)).toBe(padrao);
    });
    it('escuro -> horizonte preto em qualquer bioma', () => {
        for (const b of BIOMAS) {
            const a = ambienteDaCena({ fundo: fundo(b.id) }, true);
            expect(a.horizonte).toBe('#000000');
            expect(a.ceuTopo).toBe('#000000');
        }
        expect(ambienteDaCena(null, true).horizonte).toBe('#000000');
    });
});

describe('limitesDaCamera', () => {
    it('mapa 30', () => {
        const l = limitesDaCamera(30);
        expect(l.distanciaMinima).toBeGreaterThan(0);
        expect(l.distanciaMinima).toBeLessThan(l.distanciaMaxima);
        expect(l.anguloMaximo).toBeLessThan(Math.PI / 2);
        expect(l.anguloMaximo).toBeGreaterThan(0);
        expect(l.folga).toBeGreaterThan(0);
    });
    it.each([0, -5, NaN, undefined, null, 'abc'])('mapSize invalido %s usa lado 1', (v) => {
        const l = limitesDaCamera(v);
        expect(l.distanciaMinima).toBeCloseTo(0.2);
        expect(l.distanciaMaxima).toBe(2);
        expect(l.distanciaMinima).toBeLessThan(l.distanciaMaxima);
    });
});

describe('limitarAlvo', () => {
    const M = 30;
    const { folga } = limitesDaCamera(M);
    it('dentro nao muda', () => expect(limitarAlvo(10, 3, 20, M)).toEqual([10, 3, 20]));
    it('fora e limitado', () => {
        expect(limitarAlvo(-1000, -5, 1000, M)).toEqual([-folga, 0, M + folga]);
        expect(limitarAlvo(1000, 1000, -1000, M)).toEqual([M + folga, M / 2, -folga]);
    });
    it('limites exatos preservados', () => {
        expect(limitarAlvo(-folga, 0, M + folga, M)).toEqual([-folga, 0, M + folga]);
        expect(limitarAlvo(0, M / 2, M, M)).toEqual([0, M / 2, M]);
    });
    it('NaN/Infinity', () => {
        expect(limitarAlvo(NaN, NaN, NaN, M)).toEqual([(-folga + M + folga) / 2, M / 4, (-folga + M + folga) / 2]);
        const r = limitarAlvo(Infinity, -Infinity, undefined, M);
        expect(r.every(Number.isFinite)).toBe(true);
    });
    it('mapSize invalido nao gera NaN', () => {
        expect(limitarAlvo(5, 5, 5, NaN).every(Number.isFinite)).toBe(true);
    });
});

describe('brilhoDoArredor', () => {
    it('valores de referencia', () => {
        expect(brilhoDoArredor(0, 30)).toBeCloseTo(0.72);
        expect(brilhoDoArredor(30, 30)).toBeCloseTo(0.30);
        expect(brilhoDoArredor(300, 30)).toBeCloseTo(0.30);
        expect(brilhoDoArredor(-5, 30)).toBeCloseTo(0.72);
        expect(brilhoDoArredor(NaN, 30)).toBeCloseTo(0.72);
    });
    it('monotono nao crescente', () => {
        let ant = Infinity;
        for (let d = 0; d <= 100; d += 0.5) {
            const v = brilhoDoArredor(d, 30);
            expect(v).toBeLessThanOrEqual(ant);
            expect(v).toBeGreaterThan(0);
            ant = v;
        }
    });
    it('constantes exportadas', () => {
        expect(MARGEM_ARREDORES).toBe(1);
        expect(PX_POR_CASA_ARREDORES).toBeGreaterThan(0);
    });
});

describe('corDoArredor', () => {
    it('null para fundo ausente/invalido', () => {
        for (const f of [null, undefined, {}, { bioma: 'x' }, 'floresta']) expect(corDoArredor(f, -3, -3, 30)).toBeNull();
    });
    it.each(BIOMAS.map((b) => b.id))('%s: RGB inteiro 0..255', (id) => {
        const c = corDoArredor(fundo(id), -4, 12, 30);
        expect(c).toHaveLength(3);
        for (const v of c) { expect(Number.isInteger(v)).toBe(true); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(255); }
    });
    it('igual a terrenoEm * brilho', () => {
        const f = fundo('floresta', 42, 'elaborado');
        for (const [x, y] of [[-3, 5], [33, 10], [10, -8], [15, 40], [-10, -10]]) {
            const dx = Math.max(0, -x, x - 30), dy = Math.max(0, -y, y - 30);
            const k = brilhoDoArredor(Math.hypot(dx, dy), 30);
            const { cor } = terrenoEm(f.bioma, x, y, f.semente, true, true);
            const c = corDoArredor(f, x, y, 30);
            c.forEach((v, i) => expect(Math.abs(v - cor[i] * k)).toBeLessThanOrEqual(1));
        }
    });
    it('mais escuro mais longe', () => {
        const media = (d) => {
            let soma = 0, n = 0;
            for (const bioma of ['planicie', 'neve', 'deserto']) for (let i = 0; i < 10; i++) {
                const c = corDoArredor(fundo(bioma, 3), -d, 2 + i * 2.5, 30);
                soma += (c[0] + c[1] + c[2]) / 3; n++;
            }
            return soma / n;
        };
        expect(media(25)).toBeLessThan(media(1));
    });
    it('deterministico', () => {
        const f = fundo('montanhas', 99);
        expect(corDoArredor(f, -7, 3, 30)).toEqual(corDoArredor(f, -7, 3, 30));
    });
});
