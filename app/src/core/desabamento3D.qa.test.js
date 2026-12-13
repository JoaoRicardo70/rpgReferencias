import { describe, it, expect } from 'vitest';
import {
    DURACAO_DO_DESABAMENTO, ALTURA_POR_PEDACO, PEDACOS_MAXIMOS_POR_CASA, ALTURA_PADRAO_QUEBRADA, COR_DOS_ESCOMBROS,
    POEIRA_POR_CASA, OPACIDADE_DA_POEIRA, TREMOR_MAXIMO, DURACAO_DO_TREMOR,
    corDaEstrutura, pedacosDoDesabamento, posicaoDoPedaco, nuvensDePoeira, estadoDaPoeira,
    forcaDoTremor, tremorNoInstante, crateraDoArremesso, opacidadeDaCratera,
} from './desabamento3D';
import { FORMAS_RELEVO, corDaInstancia } from './relevo3D';

const HEX = /^#[0-9a-f]{6}$/;
const predio = (altura) => ({ x: 3, y: 4, forma: 'predio_0', altura });
const estrutura = (altura, extra = {}) => () => ({ forma: 'predio_0', altura, x: 0, y: 0, ...extra });

describe('corDaEstrutura', () => {
    it('usa a cor da primeira parte da forma (#rrggbb)', () => {
        const cor = corDaEstrutura(predio(5));
        expect(cor).toMatch(HEX);
        expect(cor).toBe(corDaInstancia(FORMAS_RELEVO.predio_0[0], predio(5)));
    });
    it('casa pela variante (telhado) e o resultado difere entre variantes', () => {
        const a = corDaEstrutura({ x: 1, y: 1, forma: 'carro', variante: 0 });
        const b = corDaEstrutura({ x: 1, y: 1, forma: 'carro', variante: 1 });
        expect(a).toMatch(HEX); expect(b).toMatch(HEX);
        expect(a).not.toBe(b);
    });
    it('é determinística para o mesmo bloco', () => {
        expect(corDaEstrutura(predio(3))).toBe(corDaEstrutura(predio(3)));
    });
    it.each([[null], [undefined], [{}], [{ forma: 'inexistente' }], [{ forma: 'toString' }], ['x'], [42]])('sem forma conhecida (%j): cor de escombro', (b) => {
        expect(corDaEstrutura(b)).toBe(COR_DOS_ESCOMBROS);
    });
});

describe('pedacosDoDesabamento', () => {
    it('é determinístico', () => {
        const q = [[3, 4], [5, 6]];
        expect(pedacosDoDesabamento(q, estrutura(5))).toEqual(pedacosDoDesabamento(q, estrutura(5)));
    });
    it('conta de pedaços = ceil(altura / ALTURA_POR_PEDACO), por casa', () => {
        expect(pedacosDoDesabamento([[1, 1]], estrutura(0.8))).toHaveLength(1);
        expect(pedacosDoDesabamento([[1, 1]], estrutura(0.81))).toHaveLength(2);
        expect(pedacosDoDesabamento([[1, 1]], estrutura(4))).toHaveLength(Math.ceil(4 / ALTURA_POR_PEDACO));
        expect(pedacosDoDesabamento([[1, 1], [2, 2]], estrutura(4))).toHaveLength(2 * Math.ceil(4 / ALTURA_POR_PEDACO));
    });
    it('limita a PEDACOS_MAXIMOS_POR_CASA', () => {
        expect(pedacosDoDesabamento([[1, 1]], estrutura(500))).toHaveLength(PEDACOS_MAXIMOS_POR_CASA);
        expect(pedacosDoDesabamento([[1, 1], [2, 1]], estrutura(500))).toHaveLength(2 * PEDACOS_MAXIMOS_POR_CASA);
    });
    it('sem altura conhecida usa ALTURA_PADRAO_QUEBRADA', () => {
        const n = Math.ceil(ALTURA_PADRAO_QUEBRADA / ALTURA_POR_PEDACO);
        [undefined, () => null, () => ({}), () => ({ altura: 0 }), () => ({ altura: -3 }), () => ({ altura: NaN }), () => ({ altura: Infinity })].forEach((f) => {
            expect(pedacosDoDesabamento([[1, 1]], f)).toHaveLength(n);
        });
    });
    it('a altura (em casas) é repartida: o topo da pilha não passa da altura da estrutura', () => {
        const h = 6;
        pedacosDoDesabamento([[2, 2]], estrutura(h)).forEach((p) => {
            expect(p.y - p.altura / 2).toBeGreaterThanOrEqual(-1e-9);
            expect(p.y + p.altura / 2).toBeLessThanOrEqual(h + 1e-9);
        });
    });
    it('todos os pedaços ficam na cor da estrutura e perto do centro da casa', () => {
        const lista = pedacosDoDesabamento([[7, 9]], estrutura(5));
        const cor = corDaEstrutura({ forma: 'predio_0', altura: 5, x: 0, y: 0 });
        lista.forEach((p) => {
            expect(p.cor).toBe(cor);
            expect(Math.abs(p.x - 7.5)).toBeLessThanOrEqual(0.15 + 1e-9);
            expect(Math.abs(p.z - 9.5)).toBeLessThanOrEqual(0.15 + 1e-9);
        });
    });
    it('sem estrutura (função ausente), a cor é a de escombros', () => {
        pedacosDoDesabamento([[1, 1]]).forEach(p => expect(p.cor).toBe(COR_DOS_ESCOMBROS));
    });
    it('cada pedaço sai com empurrão para fora, sobe um pouco e tem atraso crescente com a altura', () => {
        const lista = pedacosDoDesabamento([[2, 2]], estrutura(8));
        lista.forEach((p) => {
            expect(Math.hypot(p.vx, p.vz)).toBeGreaterThan(0);
            expect(p.vy).toBeGreaterThan(0);
            expect(p.atraso).toBeGreaterThanOrEqual(0);
            expect(p.atraso).toBeLessThan(0.25);
            expect(p.largura).toBeGreaterThan(0); expect(p.altura).toBeGreaterThan(0); expect(p.profundidade).toBeGreaterThan(0);
        });
        for (let i = 1; i < lista.length; i++) expect(lista[i].atraso).toBeGreaterThan(lista[i - 1].atraso);
    });
    it('casas diferentes dão pedaços diferentes (semente pela casa)', () => {
        const a = pedacosDoDesabamento([[1, 1]], estrutura(3));
        const b = pedacosDoDesabamento([[9, 9]], estrutura(3));
        expect(a[0].vx).not.toBe(b[0].vx);
    });
    it('passa x e y da casa para estruturaDe', () => {
        const chamadas = [];
        pedacosDoDesabamento([[3, 4], ['5', '6']], (x, y) => { chamadas.push([x, y]); return null; });
        expect(chamadas).toEqual([[3, 4], [5, 6]]);
    });
    it.each([[null], [undefined], ['abc'], [{}], [42], [[]]])('quebradas inválidas (%j) = nenhum pedaço', (q) => {
        expect(pedacosDoDesabamento(q, estrutura(3))).toEqual([]);
    });
    it('ignora casas inválidas e mantém as válidas', () => {
        expect(pedacosDoDesabamento([null, [1], 'x', [NaN, 1], [undefined, 2], [2, 2]], estrutura(0.5))).toHaveLength(1);
    });
    it('estruturaDe que não é função é ignorado', () => {
        expect(pedacosDoDesabamento([[1, 1]], 'x')).toHaveLength(Math.ceil(ALTURA_PADRAO_QUEBRADA / ALTURA_POR_PEDACO));
    });
});

describe('posicaoDoPedaco', () => {
    const pedacos = pedacosDoDesabamento([[3, 3], [4, 4], [5, 5]], estrutura(9));
    it('antes do atraso e em t=0 está parado na posição inicial', () => {
        pedacos.forEach((p) => {
            const q = posicaoDoPedaco(p, 0);
            expect(q.x).toBe(p.x); expect(q.y).toBeCloseTo(p.y, 9); expect(q.z).toBe(p.z); expect(q.angulo).toBeCloseTo(0, 12);
            const r = posicaoDoPedaco(p, p.atraso * 0.5);
            expect(r.x).toBe(p.x); expect(r.angulo).toBeCloseTo(0, 12);
        });
    });
    it('nunca fica abaixo do chão (metade da altura) em nenhum instante', () => {
        pedacos.forEach((p) => {
            for (let t = 0; t <= 10; t += 0.05) expect(posicaoDoPedaco(p, t).y).toBeGreaterThanOrEqual(p.altura / 2 - 1e-9);
        });
    });
    it('chega ao repouso e depois não se mexe mais', () => {
        pedacos.forEach((p) => {
            const fim = posicaoDoPedaco(p, DURACAO_DO_DESABAMENTO);
            expect(fim.y).toBeCloseTo(p.altura / 2, 9);
            expect(posicaoDoPedaco(p, 100)).toEqual(fim);
            expect(posicaoDoPedaco(p, 1e6)).toEqual(fim);
        });
    });
    it('o repouso acontece antes do fim do desabamento', () => {
        pedacos.forEach((p) => {
            const a = posicaoDoPedaco(p, DURACAO_DO_DESABAMENTO * 0.5);
            const b = posicaoDoPedaco(p, DURACAO_DO_DESABAMENTO);
            expect(a).toEqual(b);
        });
    });
    it('a altura diminui ao longo do tempo (queda) e anda para fora', () => {
        const p = pedacos[pedacos.length - 1];
        const alto = posicaoDoPedaco(p, p.atraso + 0.05);
        const fim = posicaoDoPedaco(p, 20);
        expect(fim.y).toBeLessThan(p.y);
        expect(Math.hypot(fim.x - p.x, fim.z - p.z)).toBeGreaterThan(0);
        expect(alto.y).toBeGreaterThanOrEqual(fim.y);
    });
    it('instante negativo = parado; t inválido = parado', () => {
        const p = pedacos[0];
        [-5, NaN, undefined, null, 'x'].forEach((t) => expect(posicaoDoPedaco(p, t)).toEqual(posicaoDoPedaco(p, 0)));
    });
    it('pedaço inválido não lança e devolve números finitos', () => {
        [null, undefined, {}, 'x'].forEach((p) => {
            const q = posicaoDoPedaco(p, 1);
            Object.values(q).forEach(v => expect(Number.isFinite(v)).toBe(true));
        });
    });
    it('é determinística', () => {
        expect(posicaoDoPedaco(pedacos[1], 0.7)).toEqual(posicaoDoPedaco(pedacos[1], 0.7));
    });
});

describe('nuvensDePoeira / estadoDaPoeira', () => {
    it('POEIRA_POR_CASA nuvens por casa, determinísticas', () => {
        const q = [[1, 1], [2, 2], [3, 3]];
        const a = nuvensDePoeira(q, estrutura(3));
        expect(a).toHaveLength(3 * POEIRA_POR_CASA);
        expect(a).toEqual(nuvensDePoeira(q, estrutura(3)));
    });
    it('raio cresce com a altura da estrutura', () => {
        const baixa = nuvensDePoeira([[1, 1]], estrutura(1));
        const alta = nuvensDePoeira([[1, 1]], estrutura(10));
        baixa.forEach((n, i) => expect(alta[i].raio).toBeGreaterThan(n.raio));
    });
    it('nuvens ficam em volta do centro da casa (±0.8)', () => {
        nuvensDePoeira([[5, 6]], estrutura(3)).forEach((n) => {
            expect(Math.abs(n.x - 5.5)).toBeLessThanOrEqual(0.8 + 1e-9);
            expect(Math.abs(n.z - 6.5)).toBeLessThanOrEqual(0.8 + 1e-9);
            expect(n.atraso).toBeGreaterThanOrEqual(0); expect(n.atraso).toBeLessThan(0.5);
        });
    });
    it.each([[null], [undefined], ['x'], [{}], [[]], [[null, [1]]]])('quebradas inválidas (%j) = sem nuvens', (q) => {
        expect(nuvensDePoeira(q, estrutura(3))).toEqual([]);
    });
    it('sem altura conhecida ainda gera nuvens', () => {
        expect(nuvensDePoeira([[1, 1]])).toHaveLength(POEIRA_POR_CASA);
    });
    const nuvens = nuvensDePoeira([[1, 1], [8, 8]], estrutura(6));
    it('começa em opacidade 0 (t=0 e antes do atraso)', () => {
        nuvens.forEach((n) => {
            expect(estadoDaPoeira(n, 0).opacidade).toBe(0);
            expect(estadoDaPoeira(n, n.atraso).opacidade).toBe(0);
            expect(estadoDaPoeira(n, -3).opacidade).toBe(0);
        });
    });
    it('some (opacidade 0) em DURACAO_DO_DESABAMENTO e depois', () => {
        nuvens.forEach((n) => {
            expect(estadoDaPoeira(n, DURACAO_DO_DESABAMENTO).opacidade).toBeCloseTo(0, 9);
            expect(estadoDaPoeira(n, DURACAO_DO_DESABAMENTO + 10).opacidade).toBeCloseTo(0, 9);
        });
    });
    it('opacidade sempre em [0, OPACIDADE_DA_POEIRA] e aparece no meio', () => {
        nuvens.forEach((n) => {
            let max = 0;
            for (let t = 0; t <= DURACAO_DO_DESABAMENTO + 1; t += 0.05) {
                const o = estadoDaPoeira(n, t).opacidade;
                expect(o).toBeGreaterThanOrEqual(0); expect(o).toBeLessThanOrEqual(OPACIDADE_DA_POEIRA + 1e-9);
                max = Math.max(max, o);
            }
            expect(max).toBeGreaterThan(0.05);
        });
    });
    it('o raio cresce (sem ultrapassar 1.2x o raio da nuvem) e a nuvem sobe', () => {
        const n = nuvens[0];
        const a = estadoDaPoeira(n, n.atraso + 0.1);
        const b = estadoDaPoeira(n, n.atraso + 3);
        expect(b.raio).toBeGreaterThan(a.raio);
        expect(b.raio).toBeLessThanOrEqual(n.raio * 1.2 + 1e-9);
        expect(b.y).toBeGreaterThan(a.y);
    });
    it('duração personalizada e entradas inválidas não geram NaN', () => {
        const n = nuvens[0];
        expect(estadoDaPoeira(n, 2, 2).opacidade).toBeCloseTo(0, 9);
        [null, undefined, {}].forEach((x) => Object.values(estadoDaPoeira(x, 1)).forEach(v => expect(Number.isFinite(v)).toBe(true)));
        Object.values(estadoDaPoeira(n, NaN)).forEach(v => expect(Number.isFinite(v)).toBe(true));
        expect(estadoDaPoeira(n, 1, 0).opacidade).toBeGreaterThanOrEqual(0);
    });
});

describe('forcaDoTremor / tremorNoInstante', () => {
    it('cresce com a altura total e fica em [0, TREMOR_MAXIMO]', () => {
        const pouca = forcaDoTremor([[1, 1]], estrutura(1));
        const mais = forcaDoTremor([[1, 1], [2, 2], [3, 3]], estrutura(4));
        expect(pouca).toBeGreaterThan(0);
        expect(mais).toBeGreaterThan(pouca);
        expect(forcaDoTremor([[1, 1]], estrutura(1e6))).toBe(TREMOR_MAXIMO);
        const muitas = Array.from({ length: 200 }, (_, i) => [i, i]);
        expect(forcaDoTremor(muitas, estrutura(50))).toBe(TREMOR_MAXIMO);
    });
    it('sem altura conhecida usa a padrão', () => {
        expect(forcaDoTremor([[1, 1]])).toBeCloseTo(ALTURA_PADRAO_QUEBRADA * 0.02, 9);
    });
    it.each([[null], [undefined], [[]], ['x'], [{}], [[null]]])('quebradas inválidas (%j): 0', (q) => {
        expect(forcaDoTremor(q, estrutura(3))).toBe(0);
    });
    it('tremor é zero a partir de DURACAO_DO_TREMOR e antes de 0', () => {
        [DURACAO_DO_TREMOR, DURACAO_DO_TREMOR + 0.001, 5, 100].forEach(t => expect(tremorNoInstante(0.3, t)).toEqual([0, 0, 0]));
        expect(tremorNoInstante(0.3, -0.1)).toEqual([0, 0, 0]);
    });
    it('tremor é limitado pela força (e pelo máximo quando a força vem de forcaDoTremor)', () => {
        const forca = forcaDoTremor(Array.from({ length: 100 }, (_, i) => [i, 0]), estrutura(30));
        expect(forca).toBe(TREMOR_MAXIMO);
        for (let t = 0; t < DURACAO_DO_TREMOR; t += 0.005) {
            tremorNoInstante(forca, t).forEach(v => expect(Math.abs(v)).toBeLessThanOrEqual(TREMOR_MAXIMO + 1e-9));
        }
    });
    it('amortece: o chacoalhão do começo é maior que o do fim', () => {
        const amp = (a, b) => { let m = 0; for (let t = a; t < b; t += 0.002) m = Math.max(m, ...tremorNoInstante(0.3, t).map(Math.abs)); return m; };
        expect(amp(0, 0.2)).toBeGreaterThan(amp(0.6, 0.8));
        expect(amp(0.6, 0.8)).toBeLessThan(0.3 * 0.1);
    });
    it('força 0, negativa, NaN ou ausente: sem tremor', () => {
        [0, -1, NaN, undefined, null, 'x'].forEach(f => expect(tremorNoInstante(f, 0.1)).toEqual([0, 0, 0]));
    });
    it('t inválido não gera NaN', () => {
        [NaN, undefined, null, 'x'].forEach(t => tremorNoInstante(0.2, t).forEach(v => expect(Number.isFinite(v)).toBe(true)));
    });
    it('é determinístico e devolve 3 componentes', () => {
        expect(tremorNoInstante(0.2, 0.3)).toEqual(tremorNoInstante(0.2, 0.3));
        expect(tremorNoInstante(0.2, 0.3)).toHaveLength(3);
    });
});

describe('crateraDoArremesso / opacidadeDaCratera', () => {
    it('jogado contra o chão (destino = impacto, z = 0): cratera no centro da casa', () => {
        expect(crateraDoArremesso({ impacto: [4, 5], destino: [4, 5, 0] })).toEqual({ x: 4.5, z: 5.5, raio: 0.9 });
    });
    it('z ausente ou negativo conta como chão', () => {
        expect(crateraDoArremesso({ impacto: [4, 5], destino: [4, 5] })).not.toBeNull();
        expect(crateraDoArremesso({ impacto: [4, 5], destino: [4, 5, -2] })).not.toBeNull();
    });
    it('aceita coordenadas numéricas em texto', () => {
        expect(crateraDoArremesso({ impacto: ['4', '5'], destino: [4, 5, 0] })).not.toBeNull();
    });
    it('destino no ar (z > 0): sem cratera', () => {
        expect(crateraDoArremesso({ impacto: [4, 5], destino: [4, 5, 3] })).toBeNull();
        expect(crateraDoArremesso({ impacto: [4, 5], destino: [4, 5, 0.01] })).toBeNull();
    });
    it('destino diferente do impacto (bateu numa parede): sem cratera', () => {
        expect(crateraDoArremesso({ impacto: [4, 5], destino: [3, 5, 0] })).toBeNull();
        expect(crateraDoArremesso({ impacto: [4, 5], destino: [4, 6, 0] })).toBeNull();
    });
    it.each([[null], [undefined], [{}], ['x'], [{ impacto: null, destino: [1, 1, 0] }], [{ impacto: [1, 1] }], [{ impacto: [1, 1], destino: 'x' }], [{ impacto: [NaN, 1], destino: [NaN, 1, 0] }], [{ impacto: 'ab', destino: [1, 1, 0] }]])('efeito inválido %j: sem cratera', (e) => {
        expect(crateraDoArremesso(e)).toBeNull();
    });
    it('opacidade da cratera: aparece de uma vez, segura 2/3 e some ao fim', () => {
        expect(opacidadeDaCratera(0)).toBeCloseTo(0.85, 9);
        expect(opacidadeDaCratera(DURACAO_DO_DESABAMENTO * 0.5)).toBeCloseTo(0.85, 9);
        expect(opacidadeDaCratera(DURACAO_DO_DESABAMENTO * (5 / 6))).toBeCloseTo(0.425, 9);
        expect(opacidadeDaCratera(DURACAO_DO_DESABAMENTO)).toBeCloseTo(0, 9);
        expect(opacidadeDaCratera(DURACAO_DO_DESABAMENTO * 3)).toBe(0);
    });
    it('monotônica no último terço e sempre em [0, 0.85]', () => {
        let anterior = 0.85;
        for (let t = 0; t <= DURACAO_DO_DESABAMENTO + 1; t += 0.05) {
            const o = opacidadeDaCratera(t);
            expect(o).toBeGreaterThanOrEqual(0); expect(o).toBeLessThanOrEqual(0.85 + 1e-9);
            expect(o).toBeLessThanOrEqual(anterior + 1e-9);
            anterior = o;
        }
    });
    it('t negativo = 0; t inválido não gera NaN; duração personalizada', () => {
        expect(opacidadeDaCratera(-1)).toBe(0);
        [NaN, undefined, null, 'x'].forEach(t => expect(Number.isFinite(opacidadeDaCratera(t))).toBe(true));
        expect(opacidadeDaCratera(2, 2)).toBeCloseTo(0, 9);
    });
});
