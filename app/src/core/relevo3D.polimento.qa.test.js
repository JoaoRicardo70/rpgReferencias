import { describe, it, expect } from 'vitest';
import { CylinderGeometry, IcosahedronGeometry } from 'three';
import {
    FORMAS_RELEVO, METROS_POR_ANDAR, ESCALA_PADRAO, COR_PECA_PADRAO, alturaDoAndar, ruidoDaCasa, corDaInstancia,
    encaixeDaParte, relevoDaCena,
} from './relevo3D';
import { obstaculosDaCena } from './obstaculos';

const FORMAS = Object.keys(FORMAS_RELEVO);
const ALTURAS = [0.15, 1, 8, 21.3];
const HEX = /^#[0-9a-f]{6}$/;
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

describe('requisito duro: topo exatamente na altura da regra', () => {
    it.each(FORMAS)('%s tem parte com topo 1', (f) => {
        expect(FORMAS_RELEVO[f].some((p) => p.topo === 1)).toBe(true);
    });
    it.each(FORMAS.flatMap((f) => ALTURAS.map((h) => [f, h])))('%s altura %s: encaixe termina em bloco.altura', (f, h) => {
        const bloco = { x: 3, y: 7, altura: h };
        let topo = 0;
        FORMAS_RELEVO[f].forEach((p) => {
            const { posicao, escala, deitado } = encaixeDaParte(bloco, p);
            topo = Math.max(topo, posicao[1] + (deitado ? escala[0] : escala[1]) / 2);
        });
        expect(topo).toBeCloseTo(h, 9);
    });
    it('prisma (cilindro de 6 lados) vai de y -0.5 a 0.5 e não passa de 0.5 em x/z', () => {
        const g = new CylinderGeometry(0.5, 0.5, 1, 6);
        g.computeBoundingBox();
        expect(g.boundingBox.min.y).toBeCloseTo(-0.5, 9);
        expect(g.boundingBox.max.y).toBeCloseTo(0.5, 9);
        for (const eixo of ['x', 'z']) {
            expect(g.boundingBox.max[eixo]).toBeLessThanOrEqual(0.5 + 1e-9);
            expect(g.boundingBox.min[eixo]).toBeGreaterThanOrEqual(-0.5 - 1e-9);
        }
    });
    it('icosaedro (detalhe 1), após a normalização, vai de -0.5 a 0.5', () => {
        const g = new IcosahedronGeometry(0.5, 1);
        g.computeBoundingBox();
        const alto = g.boundingBox.max.y - g.boundingBox.min.y;
        expect(alto).toBeGreaterThan(0.9); expect(alto).toBeLessThanOrEqual(1 + 1e-9);
        g.scale(1, 1 / alto, 1);
        g.computeBoundingBox();
        expect(g.boundingBox.min.y).toBeCloseTo(-0.5, 6);
        expect(g.boundingBox.max.y).toBeCloseTo(0.5, 6);
        expect(g.boundingBox.max.x).toBeLessThanOrEqual(0.5 + 1e-9);
        expect(g.boundingBox.max.z).toBeLessThanOrEqual(0.5 + 1e-9);
    });
    it('geometrias novas estão em uso', () => {
        const usadas = new Set(FORMAS.flatMap((f) => FORMAS_RELEVO[f].map((p) => p.geometria)));
        expect(usadas.has('prisma')).toBe(true);
        expect(usadas.has('icosaedro')).toBe(true);
    });
});

describe('ruidoDaCasa', () => {
    it('fica em [0,1] e é determinístico', () => {
        for (let x = -5; x < 30; x++) for (let y = -5; y < 30; y++) {
            const r = ruidoDaCasa(x, y, 3);
            expect(r).toBeGreaterThanOrEqual(0);
            expect(r).toBeLessThanOrEqual(1);
            expect(ruidoDaCasa(x, y, 3)).toBe(r);
        }
    });
    it('canal k diferente muda o valor na maioria das casas', () => {
        let diferentes = 0; let total = 0;
        for (let x = 0; x < 20; x++) for (let y = 0; y < 20; y++) { total++; if (ruidoDaCasa(x, y, 1) !== ruidoDaCasa(x, y, 2)) diferentes++; }
        expect(diferentes / total).toBeGreaterThan(0.9);
    });
    it('k padrão é 0', () => {
        expect(ruidoDaCasa(4, 5)).toBe(ruidoDaCasa(4, 5, 0));
    });
    it('casas vizinhas variam (não é constante)', () => {
        const s = new Set(); for (let x = 0; x < 10; x++) s.add(ruidoDaCasa(x, 0, 7));
        expect(s.size).toBeGreaterThan(5);
    });
    it.each([[-1, -1], [NaN, 3], [3, NaN], [Infinity, 2], [-Infinity, -Infinity], [1e12, 1e12], [2 ** 40, 2 ** 53], [undefined, undefined], [null, 'a'], [1.7, 2.2]])('entrada (%s, %s) sem NaN', (x, y) => {
        const r = ruidoDaCasa(x, y, 7);
        expect(Number.isNaN(r)).toBe(false);
        expect(r).toBeGreaterThanOrEqual(0);
        expect(r).toBeLessThanOrEqual(1);
    });
    it('k inválido não gera NaN', () => {
        expect(Number.isNaN(ruidoDaCasa(1, 1, NaN))).toBe(false);
        expect(Number.isNaN(ruidoDaCasa(1, 1, Infinity))).toBe(false);
    });
});

describe('corDaInstancia', () => {
    const base = '#6e665a';
    it('sempre #rrggbb', () => {
        FORMAS.forEach((f) => FORMAS_RELEVO[f].forEach((p) => {
            for (let v = 0; v < 6; v++) expect(corDaInstancia(p, { x: v * 3, y: v, variante: v })).toMatch(HEX);
        }));
    });
    it('variacao 0 devolve exatamente a cor base', () => {
        for (let x = 0; x < 10; x++) expect(corDaInstancia({ cor: base, variacao: 0 }, { x, y: x * 2, variante: 0 })).toBe(base);
        expect(corDaInstancia({ cor: base }, { x: 4, y: 4 })).toBe(base);
    });
    it('com variacao o canal fica dentro de ±variacao da base', () => {
        const v = 0.2;
        const b = rgb(base);
        for (let x = 0; x < 30; x++) for (let y = 0; y < 5; y++) {
            const c = rgb(corDaInstancia({ cor: base, variacao: v }, { x, y, variante: 0 }));
            c.forEach((canal, i) => {
                expect(canal).toBeGreaterThanOrEqual(Math.floor(b[i] * (1 - v)) - 1);
                expect(canal).toBeLessThanOrEqual(Math.ceil(b[i] * (1 + v)) + 1);
            });
        }
    });
    it('variacao realmente varia entre casas', () => {
        const s = new Set(); for (let x = 0; x < 20; x++) s.add(corDaInstancia({ cor: base, variacao: 0.2 }, { x, y: 0 }));
        expect(s.size).toBeGreaterThan(3);
    });
    it('variacao é limitada a 0.5', () => {
        const b = rgb(base);
        for (let x = 0; x < 30; x++) {
            const c = rgb(corDaInstancia({ cor: base, variacao: 5 }, { x, y: 1 }));
            c.forEach((canal, i) => { expect(canal).toBeLessThanOrEqual(Math.ceil(b[i] * 1.5) + 1); expect(canal).toBeGreaterThanOrEqual(Math.floor(b[i] * 0.5) - 1); });
        }
    });
    it('coresPorVariante usa variante % tamanho (telhado da casa: 0,1,2,0)', () => {
        const telhado = FORMAS_RELEVO.casa[1];
        expect(telhado.coresPorVariante).toHaveLength(3);
        const sem = { ...telhado, variacao: 0 };
        [0, 1, 2, 3].forEach((v, i) => {
            expect(corDaInstancia(sem, { x: 1, y: 1, variante: v })).toBe(telhado.coresPorVariante[[0, 1, 2, 0][i]]);
        });
        expect(corDaInstancia(sem, { x: 1, y: 1, variante: 7 })).toBe(telhado.coresPorVariante[1]);
    });
    it('carro tem 5 cores por variante', () => {
        const corpo = FORMAS_RELEVO.carro[0];
        expect(corpo.coresPorVariante).toHaveLength(5);
        const sem = { ...corpo, variacao: 0 };
        corpo.coresPorVariante.forEach((c, v) => expect(corDaInstancia(sem, { x: 0, y: 0, variante: v })).toBe(c));
        expect(corDaInstancia(sem, { x: 0, y: 0, variante: 5 })).toBe(corpo.coresPorVariante[0]);
    });
    it.each([[undefined], [-1], [1.5], ['2'], [NaN], [null]])('variante inválida %s cai na primeira cor', (v) => {
        const p = { cor: '#000000', coresPorVariante: ['#112233', '#445566'], variacao: 0 };
        expect(corDaInstancia(p, { x: 0, y: 0, variante: v })).toBe('#112233');
    });
    it('coresPorVariante vazio usa cor', () => {
        expect(corDaInstancia({ cor: '#102030', coresPorVariante: [] }, { x: 0, y: 0 })).toBe('#102030');
    });
    it.each([['zzz'], [''], [undefined], [null], ['#fff'], [123]])('cor inválida %s cai no padrão', (cor) => {
        expect(corDaInstancia({ cor }, { x: 0, y: 0 })).toBe(COR_PECA_PADRAO);
        const c = corDaInstancia({ cor, variacao: 0.1 }, { x: 5, y: 5 });
        expect(c).toMatch(HEX);
        const ref = rgb(COR_PECA_PADRAO);
        rgb(c).forEach((canal, i) => expect(Math.abs(canal - ref[i])).toBeLessThanOrEqual(Math.ceil(ref[i] * 0.1) + 1));
    });
    it('parte e bloco ausentes não quebram', () => {
        expect(corDaInstancia(undefined, undefined)).toBe(COR_PECA_PADRAO);
        expect(corDaInstancia(null, null)).toMatch(HEX);
    });
    it('mesmo bloco, mesma cor', () => {
        const p = FORMAS_RELEVO.arvore[1];
        const b = { x: 9, y: 4, variante: 0 };
        expect(corDaInstancia(p, b)).toBe(corDaInstancia(p, { ...b }));
    });
    it('clampa em 0..255 com #ffffff e variacao', () => {
        for (let x = 0; x < 40; x++) {
            const c = corDaInstancia({ cor: '#ffffff', variacao: 0.5 }, { x, y: x });
            expect(c).toMatch(HEX);
            rgb(c).forEach((canal) => { expect(canal).toBeLessThanOrEqual(255); expect(canal).toBeGreaterThanOrEqual(127); });
        }
        expect(corDaInstancia({ cor: '#000000', variacao: 0.5 }, { x: 1, y: 1 })).toBe('#000000');
    });
});

describe('alturaDoAndar', () => {
    it('converte 3 m em casas', () => {
        expect(METROS_POR_ANDAR).toBe(3);
        expect(alturaDoAndar(1.5)).toBe(2);
        expect(alturaDoAndar(3)).toBe(1);
        expect(alturaDoAndar(0.75)).toBe(4);
    });
    it.each([[undefined], [null], [0], [-2], [NaN], ['x']])('escala inválida %s usa o padrão', (e) => {
        expect(ESCALA_PADRAO).toBe(1.5);
        expect(alturaDoAndar(e)).toBe(2);
    });
});

describe('janelas dos prédios', () => {
    it.each([0, 1, 2, 3])('predio_%s: configuração válida só no corpo', (n) => {
        const partes = FORMAS_RELEVO[`predio_${n}`];
        const comJanela = partes.filter((p) => p.janelas);
        expect(comJanela.length).toBeGreaterThanOrEqual(1);
        comJanela.forEach((p) => {
            const j = p.janelas;
            expect(p.topo).toBeLessThan(1);
            expect(j.acesas).toBeGreaterThanOrEqual(0);
            expect(j.acesas).toBeLessThanOrEqual(1);
            expect(j.porCasa).toBeGreaterThanOrEqual(1);
            expect(j.largura).toBeGreaterThan(0); expect(j.largura).toBeLessThan(1);
            expect(j.altura).toBeGreaterThan(0); expect(j.altura).toBeLessThan(1);
            expect(j.vidro).toMatch(HEX);
            expect(j.luz).toMatch(HEX);
            expect(j.forca).toBeGreaterThan(0);
        });
        partes.filter((p) => p.topo === 1).forEach((p) => expect(p.janelas).toBeUndefined());
    });
    it('nenhuma outra forma tem janelas', () => {
        FORMAS.filter((f) => !/^predio_/.test(f)).forEach((f) => FORMAS_RELEVO[f].forEach((p) => expect(p.janelas).toBeUndefined()));
    });
    it('predio_2 mantém 2 faixas magenta largura 1.02 com topo < 1; os demais não têm faixas', () => {
        const faixas = FORMAS_RELEVO.predio_2.filter((p) => p.largura === 1.02);
        expect(faixas).toHaveLength(2);
        faixas.forEach((p) => { expect(p.topo).toBeLessThan(1); expect(p.brilho).toBe('#ff00aa'); });
        [0, 1, 3].forEach((n) => FORMAS_RELEVO[`predio_${n}`].forEach((p) => expect(p.largura).toBeLessThanOrEqual(1)));
    });
    it('variacao de todas as partes em 0..0.5', () => {
        FORMAS.forEach((f) => FORMAS_RELEVO[f].forEach((p) => {
            if (p.variacao !== undefined) { expect(p.variacao).toBeGreaterThanOrEqual(0); expect(p.variacao).toBeLessThanOrEqual(0.5); }
        }));
    });
});

describe('relevoDaCena com variante (vila)', () => {
    const cena = { fundo: { bioma: 'vila', semente: 42, detalhe: 'elaborado' } };
    const familia = (c) => { const [r, g, b] = rgb(c); const m = Math.max(r, g, b); return [r === m, g === m, b === m].join(); };
    const roxo2d = [[168, 70, 56], [96, 118, 150], [128, 98, 66]];
    it('blocos de casa levam a variante do obstáculo e o telhado fica na família do 2D', () => {
        const obs = obstaculosDaCena(cena);
        const blocos = relevoDaCena(cena, 30);
        const casas = blocos.filter((b) => b.forma === 'casa');
        expect(casas.length).toBeGreaterThan(0);
        const telhado = FORMAS_RELEVO.casa[1];
        const variantes = new Set();
        casas.forEach((b) => {
            const v = obs.get(`${b.x}_${b.y}`).variante || 0;
            expect(b.variante).toBe(v);
            expect(Number.isInteger(b.variante)).toBe(true);
            expect(b.variante).toBeGreaterThanOrEqual(0);
            variantes.add(v % 3);
            const c = corDaInstancia(telhado, b);
            expect(c).toMatch(HEX);
            const esperado2d = roxo2d[v % 3];
            const hex2d = `#${esperado2d.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
            expect(familia(c)).toBe(familia(hex2d));
        });
        expect(variantes.size).toBeGreaterThan(1);
    });
    it('todos os blocos têm variante inteira >= 0', () => {
        relevoDaCena(cena, 30).forEach((b) => { expect(Number.isInteger(b.variante)).toBe(true); expect(b.variante).toBeGreaterThanOrEqual(0); });
    });
});
