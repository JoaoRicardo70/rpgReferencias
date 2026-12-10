// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { celulaParaCaber, celulaParaLargura, proximaCelula, lerZoomMapa, gravarZoomMapa, CELULA_MINIMA, CELULA_MAXIMA, CELULA_FOCO } from './enquadramentoMapa';

beforeEach(() => localStorage.clear());

describe('celulaParaCaber / celulaParaLargura', () => {
    it('usa o menor lado da area, descontando borda e vaos', () => {
        expect(celulaParaCaber({ largura: 900, altura: 600 }, 30)).toBe(18);
        expect(celulaParaCaber({ largura: 600, altura: 900 }, 30)).toBe(18);
    });
    it('respeita minimo e maximo', () => {
        expect(celulaParaCaber({ largura: 50, altura: 50 }, 30)).toBe(CELULA_MINIMA);
        expect(celulaParaCaber({ largura: 9000, altura: 9000 }, 5)).toBe(CELULA_MAXIMA);
    });
    it('area nao medida ou casas invalidas devolve null', () => {
        expect(celulaParaCaber(null, 30)).toBeNull();
        expect(celulaParaCaber({ largura: 0, altura: 600 }, 30)).toBeNull();
        expect(celulaParaCaber({ largura: 600, altura: 600 }, 0)).toBeNull();
        expect(celulaParaLargura({ largura: 0 }, 30)).toBeNull();
    });
    it('largura ignora a altura e desconta a barra de rolagem', () => {
        expect(celulaParaLargura({ largura: 900, altura: 100 }, 30)).toBe(28);
    });
});

describe('proximaCelula', () => {
    it('aproxima e afasta em passos', () => {
        expect(proximaCelula(40, 1, 18)).toBe(48);
        expect(proximaCelula(40, -1, 18)).toBe(33);
    });
    it('anda ao menos 2px', () => {
        expect(proximaCelula(10, 1, null)).toBe(12);
    });
    it('nao passa do maximo nem fica menor que o mapa inteiro', () => {
        expect(proximaCelula(CELULA_MAXIMA, 1, 18)).toBe(CELULA_MAXIMA);
        expect(proximaCelula(19, -1, 18)).toBe(18);
        expect(proximaCelula(10, -1, null)).toBe(CELULA_MINIMA);
    });
    it('valor atual invalido parte do padrao', () => {
        expect(proximaCelula(undefined, 1, null)).toBe(Math.round(CELULA_FOCO * 1.2));
    });
});

describe('zoom guardado', () => {
    it('padrao e ajustar', () => expect(lerZoomMapa()).toBe('ajustar'));
    it.each(['ajustar', 'largura', 33])('grava e le %s', (v) => {
        gravarZoomMapa(v);
        expect(lerZoomMapa()).toBe(v);
    });
    it('lixo vira ajustar e numero fora da faixa e limitado', () => {
        localStorage.setItem('rpg_mapa_zoom', 'abc');
        expect(lerZoomMapa()).toBe('ajustar');
        localStorage.setItem('rpg_mapa_zoom', '-5');
        expect(lerZoomMapa()).toBe('ajustar');
        localStorage.setItem('rpg_mapa_zoom', '5000');
        expect(lerZoomMapa()).toBe(CELULA_MAXIMA);
    });
    it('sem localStorage nao quebra', () => {
        const g = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('x'); });
        const s = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('x'); });
        expect(lerZoomMapa()).toBe('ajustar');
        expect(() => gravarZoomMapa(20)).not.toThrow();
        g.mockRestore(); s.mockRestore();
    });
});
