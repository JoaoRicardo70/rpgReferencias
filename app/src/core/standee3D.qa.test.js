import { describe, it, expect } from 'vitest';
import * as S from './standee3D';
const { recorteCobrir, letraDoToken, imagemDoToken, anguloParaCamera, alturaDoRotulo } = S;

describe('constantes', () => {
    it('proporcao em pixels acompanha a da placa', () => {
        expect(S.PX_ALTURA_PLACA).toBe(Math.round(S.PX_LARGURA_PLACA * (S.ALTURA_PLACA / S.LARGURA_PLACA)));
        expect(S.PX_ALTURA_PLACA).toBe(352);
    });
    it('a placa cabe sobre a base e a ancora e valida', () => {
        expect(S.LARGURA_PLACA).toBeLessThanOrEqual(S.RAIO_BASE * 2 + 0.1);
        expect(S.ANCORA_VERTICAL).toBeGreaterThanOrEqual(0);
        expect(S.ANCORA_VERTICAL).toBeLessThanOrEqual(1);
    });
});

describe('recorteCobrir', () => {
    it('mesma proporcao: usa a imagem toda', () => {
        expect(recorteCobrir(200, 100, 100, 50)).toEqual({ sx: 0, sy: 0, sw: 200, sh: 100 });
    });
    it('imagem mais larga: corta laterais, centrado', () => {
        expect(recorteCobrir(400, 100, 100, 100)).toEqual({ sx: 150, sy: 0, sw: 100, sh: 100 });
    });
    it('imagem mais alta: corta em cima/embaixo com ancora padrao 0.3', () => {
        const r = recorteCobrir(100, 400, 100, 100);
        expect(r).toEqual({ sx: 0, sy: 300 * S.ANCORA_VERTICAL, sw: 100, sh: 100 });
    });
    it('ancora 0 = topo, 1 = base, 0.5 = centro', () => {
        expect(recorteCobrir(100, 400, 100, 100, 0).sy).toBe(0);
        expect(recorteCobrir(100, 400, 100, 100, 1).sy).toBe(300);
        expect(recorteCobrir(100, 400, 100, 100, 0.5).sy).toBe(150);
    });
    it('ancora fora de [0,1] e limitada; NaN vira 0.5', () => {
        expect(recorteCobrir(100, 400, 100, 100, -5).sy).toBe(0);
        expect(recorteCobrir(100, 400, 100, 100, 9).sy).toBe(300);
        expect(recorteCobrir(100, 400, 100, 100, NaN).sy).toBe(150);
    });
    it('o corte sempre tem a proporcao do alvo e cabe na imagem', () => {
        for (const [w, h] of [[640, 480], [480, 640], [1, 1000], [1000, 1], [256, 352], [333, 77]]) {
            const r = recorteCobrir(w, h, S.PX_LARGURA_PLACA, S.PX_ALTURA_PLACA);
            expect(r.sw / r.sh).toBeCloseTo(S.PX_LARGURA_PLACA / S.PX_ALTURA_PLACA, 6);
            expect(r.sx).toBeGreaterThanOrEqual(0);
            expect(r.sy).toBeGreaterThanOrEqual(0);
            expect(r.sx + r.sw).toBeLessThanOrEqual(w + 1e-9);
            expect(r.sy + r.sh).toBeLessThanOrEqual(h + 1e-9);
        }
    });
    it.each([[0, 10, 10, 10], [10, 0, 10, 10], [10, 10, 0, 10], [10, 10, 10, 0], [-1, 10, 10, 10], [NaN, 10, 10, 10], [undefined, 10, 10, 10]])(
        'medidas invalidas %j -> null', (...a) => { expect(recorteCobrir(...a)).toBeNull(); });
});

describe('letraDoToken', () => {
    it('inicial maiuscula do nome (com trim)', () => {
        expect(letraDoToken({ nome: 'alice' })).toBe('A');
        expect(letraDoToken({ nome: '  bruno ' })).toBe('B');
    });
    it('vulto, sem token, nome vazio ou invalido: ?', () => {
        expect(letraDoToken({ nome: 'Alice', vulto: true })).toBe('?');
        expect(letraDoToken(null)).toBe('?');
        expect(letraDoToken(undefined)).toBe('?');
        expect(letraDoToken({ nome: '   ' })).toBe('?');
        expect(letraDoToken({})).toBe('?');
        expect(letraDoToken({ nome: 42 })).toBe('?');
    });
    it('unicode: emoji (par substituto) nao e partido; acento maiusculo', () => {
        expect(letraDoToken({ nome: '😀 Rei' })).toBe('😀');
        expect(letraDoToken({ nome: 'átila' })).toBe('Á');
    });
});

describe('imagemDoToken', () => {
    it('devolve a imagem sem espacos', () => {
        expect(imagemDoToken({ img: ' https://x/a.png ' })).toBe('https://x/a.png');
        expect(imagemDoToken({ img: 'data:image/png;base64,AAA' })).toBe('data:image/png;base64,AAA');
    });
    it('vulto nunca mostra imagem, mesmo com img', () => {
        expect(imagemDoToken({ vulto: true, img: 'https://x/a.png' })).toBe('');
    });
    it('sem token, sem img, vazia ou nao-texto: vazio', () => {
        expect(imagemDoToken(null)).toBe('');
        expect(imagemDoToken({})).toBe('');
        expect(imagemDoToken({ img: '   ' })).toBe('');
        expect(imagemDoToken({ img: 5 })).toBe('');
        expect(imagemDoToken({ img: null })).toBe('');
    });
});

describe('anguloParaCamera', () => {
    it('camera em +Z: 0; +X: pi/2; -Z: pi; -X: -pi/2', () => {
        expect(anguloParaCamera(0, 0, 0, 5)).toBeCloseTo(0);
        expect(anguloParaCamera(0, 0, 5, 0)).toBeCloseTo(Math.PI / 2);
        expect(Math.abs(anguloParaCamera(0, 0, 0, -5))).toBeCloseTo(Math.PI);
        expect(anguloParaCamera(0, 0, -5, 0)).toBeCloseTo(-Math.PI / 2);
    });
    it('relativo a posicao do token', () => {
        expect(anguloParaCamera(10, 10, 10, 20)).toBeCloseTo(0);
        expect(anguloParaCamera(10, 10, 20, 20)).toBeCloseTo(Math.PI / 4);
    });
    it('camera exatamente em cima do token ou valores invalidos: 0', () => {
        expect(anguloParaCamera(3, 3, 3, 3)).toBe(0);
        expect(anguloParaCamera(NaN, 0, 1, 1)).toBe(0);
        expect(anguloParaCamera(0, 0, Infinity, 1)).toBe(0);
        expect(anguloParaCamera(0, 0, undefined, 1)).toBe(0);
    });
});

describe('alturaDoRotulo', () => {
    it('base + placa + folga', () => {
        expect(alturaDoRotulo()).toBeCloseTo(S.ALTURA_BASE + S.ALTURA_PLACA + S.FOLGA_DO_ROTULO);
        expect(alturaDoRotulo()).toBeGreaterThan(S.ALTURA_PLACA);
    });
});
