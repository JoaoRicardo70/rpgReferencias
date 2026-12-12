import { describe, it, expect } from 'vitest';
import { progressoNoTrajeto, posicaoNoTrajeto } from './movimento3D';
import { trajetoDoArremesso } from './arremesso3D';

const a = { arremesso: true };
const n = { voando: false };

describe('progressoNoTrajeto', () => {
    it('extremos 0 e 1 em ambos os estilos', () => {
        [a, n].forEach((tr) => { expect(progressoNoTrajeto(tr, 0)).toBe(0); expect(progressoNoTrajeto(tr, 1)).toBeCloseTo(1, 12); });
    });
    it('t fora de [0,1], NaN e string são limitados', () => {
        [a, n].forEach((tr) => {
            expect(progressoNoTrajeto(tr, -5)).toBe(0);
            expect(progressoNoTrajeto(tr, 7)).toBeCloseTo(1, 12);
            expect(progressoNoTrajeto(tr, NaN)).toBe(0);
            expect(progressoNoTrajeto(tr, undefined)).toBe(0);
        });
    });
    it('smoothstep sem arremesso: 0.5 em t=0.5 e simétrico', () => {
        expect(progressoNoTrajeto(n, 0.5)).toBeCloseTo(0.5);
        expect(progressoNoTrajeto(n, 0.25) + progressoNoTrajeto(n, 0.75)).toBeCloseTo(1);
    });
    it('trajeto null/undefined usa smoothstep', () => {
        expect(progressoNoTrajeto(null, 0.5)).toBeCloseTo(0.5);
        expect(progressoNoTrajeto(undefined, 0.5)).toBeCloseTo(0.5);
    });
    it('arremesso sai disparado (adianta o smoothstep no começo) e é monótono', () => {
        expect(progressoNoTrajeto(a, 0.2)).toBeGreaterThan(progressoNoTrajeto(n, 0.2));
        expect(progressoNoTrajeto(a, 0.5)).toBeGreaterThan(0.7);
        let ant = -1;
        for (let t = 0; t <= 1.0001; t += 0.02) { const p = progressoNoTrajeto(a, t); expect(p).toBeGreaterThanOrEqual(ant); ant = p; }
    });
    it('desacelera: o ganho por passo diminui', () => {
        const d1 = progressoNoTrajeto(a, 0.1) - progressoNoTrajeto(a, 0);
        const d2 = progressoNoTrajeto(a, 0.9) - progressoNoTrajeto(a, 0.8);
        expect(d1).toBeGreaterThan(d2);
    });
});

describe('posicaoNoTrajeto usa progressoNoTrajeto', () => {
    it('arremesso: chega mais longe cedo que a pé; termina no último ponto', () => {
        const pontos = [[0, 0, 0], [10, 0, 0]];
        const pe = { pontos, comprimento: 10, duracao: 1 };
        const ar = { ...pe, arremesso: true };
        expect(posicaoNoTrajeto(ar, 0.2)[0]).toBeGreaterThan(posicaoNoTrajeto(pe, 0.2)[0]);
        expect(posicaoNoTrajeto(ar, 1)).toEqual([10, 0, 0]);
        expect(posicaoNoTrajeto(ar, 0.3)[0]).toBeCloseTo(progressoNoTrajeto(ar, 0.3) * 10);
        expect(posicaoNoTrajeto(pe, 0.3)[0]).toBeCloseTo(progressoNoTrajeto(pe, 0.3) * 10);
    });
    it('trajeto real de arremesso: começa na origem e termina no destino', () => {
        const tr = trajetoDoArremesso([0.5, 0, 0.5], { x: 6, y: 0, alt: 0 }, [7, 0]);
        expect(posicaoNoTrajeto(tr, 0)).toEqual(tr.pontos[0]);
        expect(posicaoNoTrajeto(tr, 1)).toEqual([6.5, 0, 0.5]);
    });
});
