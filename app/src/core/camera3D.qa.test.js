import { describe, it, expect } from 'vitest';
import {
    CAMERA_LIVRE, CAMERA_SEGUIR, CAMERA_PRIMEIRA_PESSOA, MODOS_DE_CAMERA, ALTURA_DOS_OLHOS, INCLINACAO_MAXIMA,
    ARRASTE_QUE_NAO_E_CLIQUE, DISTANCIA_AO_FOCAR, ALTURA_AO_FOCAR, RAPIDEZ_DE_SEGUIR,
    modoDeCameraValido, fracaoDeSeguir, passoAteOAlvo, limitarInclinacao, direcaoDoOlhar, giroParaDirecao, giroAoEntrar,
    posicaoDosOlhos, posicaoAtras, foiArraste,
} from './camera3D';
import { ALTURA_BASE, ALTURA_PLACA } from './standee3D';

describe('modoDeCameraValido', () => {
    it('aceita os três modos', () => {
        MODOS_DE_CAMERA.forEach(m => expect(modoDeCameraValido(m)).toBe(m));
        expect(MODOS_DE_CAMERA).toEqual([CAMERA_LIVRE, CAMERA_SEGUIR, CAMERA_PRIMEIRA_PESSOA]);
    });
    it('qualquer outra coisa vira livre', () => {
        [undefined, null, '', 'voar', 1, {}, 'LIVRE'].forEach(m => expect(modoDeCameraValido(m)).toBe(CAMERA_LIVRE));
    });
});

describe('fracaoDeSeguir / passoAteOAlvo', () => {
    it('0 sem tempo, entre 0 e 1 e crescente com o delta', () => {
        expect(fracaoDeSeguir(0)).toBe(0);
        const a = fracaoDeSeguir(0.016); const b = fracaoDeSeguir(0.05);
        expect(a).toBeGreaterThan(0); expect(b).toBeGreaterThan(a); expect(b).toBeLessThan(1);
    });
    it('delta enorme é limitado a 0.1 s; negativo/NaN = 0', () => {
        expect(fracaoDeSeguir(10)).toBe(fracaoDeSeguir(0.1));
        expect(fracaoDeSeguir(-1)).toBe(0);
        expect(fracaoDeSeguir(NaN)).toBe(0);
        expect(fracaoDeSeguir(0.1)).toBeCloseTo(1 - Math.exp(-RAPIDEZ_DE_SEGUIR * 0.1));
    });
    it('rapidez maior anda mais', () => {
        expect(fracaoDeSeguir(0.05, 20)).toBeGreaterThan(fracaoDeSeguir(0.05, 2));
    });
    it('independente da taxa de quadros (dois meio-passos ≈ um passo)', () => {
        const um = fracaoDeSeguir(0.04);
        const dois = 1 - (1 - fracaoDeSeguir(0.02)) ** 2;
        expect(dois).toBeCloseTo(um, 10);
    });
    it('passo aponta para o destino na fração certa', () => {
        const f = fracaoDeSeguir(0.05);
        const p = passoAteOAlvo([0, 0, 0], [10, -4, 2], 0.05);
        expect(p[0]).toBeCloseTo(10 * f); expect(p[1]).toBeCloseTo(-4 * f); expect(p[2]).toBeCloseTo(2 * f);
    });
    it('já no destino: passo zero; entradas ausentes não dão NaN', () => {
        expect(passoAteOAlvo([1, 2, 3], [1, 2, 3], 0.05)).toEqual([0, 0, 0]);
        passoAteOAlvo(null, undefined, 0.05).forEach(v => expect(v).toBe(0));
        passoAteOAlvo([1], ['a', null, 5], 0.05).forEach(v => expect(Number.isFinite(v)).toBe(true));
    });
});

describe('limitarInclinacao', () => {
    it('limita em ±máximo e mantém o que está dentro', () => {
        expect(limitarInclinacao(5)).toBe(INCLINACAO_MAXIMA);
        expect(limitarInclinacao(-5)).toBe(-INCLINACAO_MAXIMA);
        expect(limitarInclinacao(0.3)).toBe(0.3);
        expect(limitarInclinacao(NaN)).toBe(0);
        expect(limitarInclinacao(undefined)).toBe(0);
        expect(limitarInclinacao(Infinity)).toBe(0); // não finito vira 0
    });
});

describe('direcaoDoOlhar', () => {
    const norma = (v) => Math.hypot(...v);
    it('giro 0 e inclinação 0 olha para -Z', () => {
        const d = direcaoDoOlhar(0, 0);
        expect(d[0]).toBeCloseTo(0); expect(d[1]).toBeCloseTo(0); expect(d[2]).toBeCloseTo(-1);
    });
    it('é sempre vetor unitário', () => {
        for (let g = -7; g <= 7; g += 0.7) for (let i = -2; i <= 2; i += 0.5) expect(norma(direcaoDoOlhar(g, i))).toBeCloseTo(1, 10);
    });
    it('giro +90° olha para -X; -90° para +X (como rotation.y do three)', () => {
        const a = direcaoDoOlhar(Math.PI / 2, 0); const b = direcaoDoOlhar(-Math.PI / 2, 0);
        expect(a[0]).toBeCloseTo(-1); expect(a[2]).toBeCloseTo(0);
        expect(b[0]).toBeCloseTo(1);
    });
    it('inclinação positiva olha para cima; é limitada', () => {
        expect(direcaoDoOlhar(0, 0.5)[1]).toBeGreaterThan(0);
        expect(direcaoDoOlhar(0, -0.5)[1]).toBeLessThan(0);
        expect(direcaoDoOlhar(0, 99)[1]).toBeCloseTo(Math.sin(INCLINACAO_MAXIMA));
    });
    it('entradas inválidas -> padrão', () => {
        const d = direcaoDoOlhar(undefined, 'x');
        expect(d[2]).toBeCloseTo(-1);
    });
    it('consistente com a convenção da câmera do three (YXZ)', async () => {
        const { Euler, Vector3 } = await import('three');
        [[0.4, 0.3], [-1.2, -0.7], [2.5, 0.9]].forEach(([g, i]) => {
            const v = new Vector3(0, 0, -1).applyEuler(new Euler(i, g, 0, 'YXZ'));
            const d = direcaoDoOlhar(g, i);
            expect(v.x).toBeCloseTo(d[0], 6); expect(v.y).toBeCloseTo(d[1], 6); expect(v.z).toBeCloseTo(d[2], 6);
        });
    });
});

describe('giroParaDirecao / giroAoEntrar', () => {
    it('sem direção -> 0', () => {
        expect(giroParaDirecao(0, 0)).toBe(0);
        expect(giroParaDirecao(NaN, undefined)).toBe(0);
    });
    it('direcaoDoOlhar(giroParaDirecao(d)) aponta para d', () => {
        [[1, 0], [0, 1], [-1, 0], [0, -1], [3, -4], [-2, -7], [5, 5]].forEach(([dx, dz]) => {
            const d = direcaoDoOlhar(giroParaDirecao(dx, dz), 0);
            const n = Math.hypot(dx, dz);
            expect(d[0]).toBeCloseTo(dx / n, 8); expect(d[2]).toBeCloseTo(dz / n, 8);
        });
    });
    it('giroAoEntrar olha da câmera para o personagem', () => {
        const cam = [10, 8, 10]; const pers = [4, 0, 2];
        const d = direcaoDoOlhar(giroAoEntrar(cam, pers), 0);
        const n = Math.hypot(pers[0] - cam[0], pers[2] - cam[2]);
        expect(d[0]).toBeCloseTo((pers[0] - cam[0]) / n, 8);
        expect(d[2]).toBeCloseTo((pers[2] - cam[2]) / n, 8);
    });
    it('câmera em cima do personagem ou entradas ausentes -> 0 sem NaN', () => {
        expect(giroAoEntrar([1, 5, 1], [1, 0, 1])).toBe(0);
        expect(Number.isFinite(giroAoEntrar(null, undefined))).toBe(true);
    });
});

describe('posicaoDosOlhos', () => {
    it('soma a altura dos olhos', () => {
        expect(ALTURA_DOS_OLHOS).toBeCloseTo(ALTURA_BASE + ALTURA_PLACA * 0.85);
        expect(posicaoDosOlhos([3, 2, 5])).toEqual([3, 2 + ALTURA_DOS_OLHOS, 5]);
    });
    it('ausente -> 0 + olhos', () => {
        expect(posicaoDosOlhos(null)).toEqual([0, ALTURA_DOS_OLHOS, 0]);
        expect(posicaoDosOlhos([NaN, 'x', undefined])).toEqual([0, ALTURA_DOS_OLHOS, 0]);
    });
});

describe('posicaoAtras', () => {
    it('fica atrás (oposto ao olhar) na distância e altura padrão', () => {
        const p = posicaoAtras([5, 1, 5], 0);
        expect(p[0]).toBeCloseTo(5); expect(p[1]).toBeCloseTo(1 + ALTURA_AO_FOCAR); expect(p[2]).toBeCloseTo(5 + DISTANCIA_AO_FOCAR);
    });
    it('olhar da posição atrás para o personagem tem a direção do giro', () => {
        [0, 1, -2, 3.3].forEach((g) => {
            const pers = [7, 0, -3];
            const p = posicaoAtras(pers, g, 6, 4);
            expect(Math.hypot(p[0] - pers[0], p[2] - pers[2])).toBeCloseTo(6);
            const d = direcaoDoOlhar(g, 0);
            expect((pers[0] - p[0]) / 6).toBeCloseTo(d[0], 8);
            expect((pers[2] - p[2]) / 6).toBeCloseTo(d[2], 8);
        });
    });
    it('distância e altura personalizadas; personagem ausente não dá NaN', () => {
        expect(posicaoAtras([0, 0, 0], 0, 2, 3)).toEqual([0, 3, 2].map((v, i) => (i === 0 ? expect.closeTo(0) : v)));
        posicaoAtras(null, undefined).forEach(v => expect(Number.isFinite(v)).toBe(true));
    });
});

describe('foiArraste', () => {
    it('só passa de 6 pixels', () => {
        expect(ARRASTE_QUE_NAO_E_CLIQUE).toBe(6);
        expect(foiArraste(6)).toBe(false);
        expect(foiArraste(6.01)).toBe(true);
        expect(foiArraste(0)).toBe(false);
        expect(foiArraste(100)).toBe(true);
    });
    it('ausente/inválido não é arraste', () => {
        [undefined, null, NaN, 'x', {}].forEach(v => expect(foiArraste(v)).toBe(false));
    });
});
