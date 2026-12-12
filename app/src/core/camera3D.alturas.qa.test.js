import { describe, it, expect } from 'vitest';
import {
    FOLGA_DA_CAMERA, AMOSTRAS_DA_VISTA, SUBIDA_MAXIMA_PARA_VER, PERTO_DEMAIS_PARA_TAPAR,
    alturaMinimaDaCamera, alturaParaVerOAlvo,
} from './camera3D';

const mapa = (o) => new Map(Object.entries(o));

describe('alturaMinimaDaCamera', () => {
    it('relevo da casa + folga', () => {
        expect(alturaMinimaDaCamera(mapa({ '2_3': 2 }), 2.7, 3.2)).toBeCloseTo(2 + FOLGA_DA_CAMERA);
    });
    it('casa sem relevo / fora do mapa = só a folga', () => {
        expect(alturaMinimaDaCamera(mapa({ '2_3': 2 }), 9, 9)).toBeCloseTo(FOLGA_DA_CAMERA);
        expect(alturaMinimaDaCamera(mapa({}), -5.5, 400)).toBeCloseTo(FOLGA_DA_CAMERA);
    });
    it('usa floor (coordenada negativa cai na casa anterior)', () => {
        expect(alturaMinimaDaCamera(mapa({ '-1_0': 4 }), -0.5, 0.5)).toBeCloseTo(4 + FOLGA_DA_CAMERA);
    });
    it('alturas ausente/inválido/ valor lixo não quebra', () => {
        [undefined, null, {}, [], 'x'].forEach((a) => expect(alturaMinimaDaCamera(a, 1, 1)).toBeCloseTo(FOLGA_DA_CAMERA));
        expect(alturaMinimaDaCamera(mapa({ '0_0': 'abc' }), 0.5, 0.5)).toBeCloseTo(FOLGA_DA_CAMERA);
        expect(alturaMinimaDaCamera(mapa({ '0_0': 3 }), NaN, undefined)).toBeCloseTo(3 + FOLGA_DA_CAMERA);
    });
});

describe('alturaParaVerOAlvo', () => {
    const alvo = [0.5, 0, 0.5];
    const camera = [0.5, 10, 10.5];
    it('sem nada no meio: -Infinity', () => {
        expect(alturaParaVerOAlvo(mapa({}), camera, alvo)).toBe(-Infinity);
        expect(alturaParaVerOAlvo(mapa({ '9_9': 5 }), camera, alvo)).toBe(-Infinity);
    });
    it('entradas ausentes/inválidas: -Infinity', () => {
        expect(alturaParaVerOAlvo(null, camera, alvo)).toBe(-Infinity);
        expect(alturaParaVerOAlvo(undefined, camera, alvo)).toBe(-Infinity);
        expect(alturaParaVerOAlvo({}, camera, alvo)).toBe(-Infinity);
        expect(alturaParaVerOAlvo(mapa({ '0_5': 2 }), null, alvo)).toBe(-Infinity);
        expect(alturaParaVerOAlvo(mapa({ '0_5': 2 }), camera, undefined)).toBe(-Infinity);
    });
    it('prédio no meio: exige a altura para a linha passar por cima (primeira amostra dentro da casa)', () => {
        // casa 0_5 cobre z em [5,6): u = (z - 0.5)/10 -> primeira amostra i=11 (u=11/24)
        const u = 11 / AMOSTRAS_DA_VISTA;
        const esperado = (2 + FOLGA_DA_CAMERA) / u;
        expect(alturaParaVerOAlvo(mapa({ '0_5': 2 }), camera, alvo)).toBeCloseTo(esperado, 6);
        expect(esperado).toBeLessThan(SUBIDA_MAXIMA_PARA_VER);
    });
    it('já enxerga por cima (câmera mais alta que o necessário): o valor devolvido fica abaixo dela', () => {
        const r = alturaParaVerOAlvo(mapa({ '0_5': 2 }), [0.5, 12, 10.5], alvo);
        expect(r).toBeLessThan(12);
    });
    it('vários prédios: vale o mais exigente', () => {
        const so1 = alturaParaVerOAlvo(mapa({ '0_5': 2 }), camera, alvo);
        const dois = alturaParaVerOAlvo(mapa({ '0_5': 2, '0_8': 1 }), camera, alvo);
        const so2 = alturaParaVerOAlvo(mapa({ '0_8': 1 }), camera, alvo);
        expect(dois).toBeCloseTo(Math.max(so1, so2), 9);
    });
    it('teto: alvo y + SUBIDA_MAXIMA_PARA_VER', () => {
        expect(alturaParaVerOAlvo(mapa({ '0_5': 500 }), camera, alvo)).toBeCloseTo(SUBIDA_MAXIMA_PARA_VER);
        expect(alturaParaVerOAlvo(mapa({ '0_5': 500 }), camera, [0.5, 3, 0.5])).toBeCloseTo(3 + SUBIDA_MAXIMA_PARA_VER);
    });
    it('a casa do próprio alvo não tapa (em cima de um telhado)', () => {
        expect(alturaParaVerOAlvo(mapa({ '0_0': 50 }), camera, alvo)).toBe(-Infinity);
    });
    it('os primeiros 15% da linha junto ao alvo não contam', () => {
        // casa 0_1: z em [1,2): u em [0.05,0.15) -> amostras i=2,3 (u=0.083, 0.125) ignoradas
        expect(PERTO_DEMAIS_PARA_TAPAR).toBeCloseTo(0.15);
        expect(alturaParaVerOAlvo(mapa({ '0_1': 5 }), camera, alvo)).toBe(-Infinity);
        // mas uma casa um pouco mais longe (0_2: u [0.15,0.25)) conta
        expect(alturaParaVerOAlvo(mapa({ '0_2': 5 }), camera, alvo)).toBeGreaterThan(0);
    });
    it('relevo 0 ou negativo não tapa', () => {
        expect(alturaParaVerOAlvo(mapa({ '0_5': 0, '0_6': -3 }), camera, alvo)).toBe(-Infinity);
    });
    it('câmera exatamente sobre o alvo (mesma casa): -Infinity', () => {
        expect(alturaParaVerOAlvo(mapa({ '0_0': 3 }), [0.5, 8, 0.5], alvo)).toBe(-Infinity);
    });
    it('funciona na diagonal e com coordenadas negativas', () => {
        const r = alturaParaVerOAlvo(mapa({ '-3_-3': 2 }), [-8.5, 10, -8.5], [-0.5, 0, -0.5]);
        expect(r).toBeGreaterThan(0);
    });
});
