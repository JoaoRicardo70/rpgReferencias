import { describe, it, expect } from 'vitest';
import {
    metrosPorCasa, metrosEmCasas, relevoDaCena, agruparPorForma, casaDoPonto,
    FORMAS_RELEVO, MODELOS_PREDIO, ALTURA_ESCOMBROS, ESCALA_PADRAO,
} from './relevo3D';
import { obstaculosDaCena } from './obstaculos';

const GERADA = { fundo: { bioma: 'montanhas', semente: 42, detalhe: 'elaborado' } };

describe('relevo3D - constantes', () => {
    it('valores esperados', () => {
        expect(ESCALA_PADRAO).toBe(1.5);
        expect(ALTURA_ESCOMBROS).toBe(0.15);
        ['manual_leve', 'manual_medio', 'manual_duro', 'escombros', 'pico', 'predio_0', 'predio_1', 'predio_2', 'predio_3'].forEach((f) => expect(FORMAS_RELEVO[f]).toBeTruthy());
        expect(MODELOS_PREDIO).toBe(4);
    });
});

describe('metrosPorCasa', () => {
    it('usa a escala da cena', () => expect(metrosPorCasa({ escala: 3 })).toBe(3));
    it.each([[undefined], [0], [-2], [NaN], ['abc'], [Infinity], [null]])('padrão para escala %s', (e) => {
        expect(metrosPorCasa({ escala: e })).toBe(ESCALA_PADRAO);
    });
    it('aceita string numérica', () => expect(metrosPorCasa({ escala: '2' })).toBe(2));
    it('cena null/undefined', () => {
        expect(metrosPorCasa(null)).toBe(ESCALA_PADRAO);
        expect(metrosPorCasa(undefined)).toBe(ESCALA_PADRAO);
    });
});

describe('metrosEmCasas', () => {
    it('converte', () => expect(metrosEmCasas(3, 1.5)).toBe(2));
    it('escala padrão se omitida', () => expect(metrosEmCasas(3)).toBe(2));
    it.each([[-5], [0], [NaN], ['x'], [undefined], [null], [Infinity]])('inválido %s vira 0', (m) => {
        expect(metrosEmCasas(m, 1.5)).toBe(0);
    });
    it('string numérica', () => expect(metrosEmCasas('3', 1.5)).toBe(2));
    it('escala inválida cai no padrão', () => {
        expect(metrosEmCasas(3, 0)).toBe(2);
        expect(metrosEmCasas(3, -1)).toBe(2);
        expect(metrosEmCasas(3, NaN)).toBe(2);
    });
});

describe('relevoDaCena - caminho feliz', () => {
    it('duro h=12 escala 1.5 -> 8 casas', () => {
        const r = relevoDaCena({ escala: 1.5, obstaculos: { '3_4': { t: 'duro', h: 12 } } }, 30);
        expect(r).toHaveLength(1);
        expect(r[0]).toMatchObject({ x: 3, y: 4, altura: 8, metros: 12, tipo: 'duro' });
        expect(typeof r[0].nome).toBe('string');
    });
    it('sem escala usa padrão', () => {
        [undefined, 0, -3, NaN, 'abc'].forEach((e) => {
            const r = relevoDaCena({ escala: e, obstaculos: { '1_1': { t: 'duro', h: 12 } } }, 30);
            expect(r[0].altura).toBe(8);
        });
    });
    it('escala 3 divide altura', () => {
        const r = relevoDaCena({ escala: 3, obstaculos: { '1_1': { t: 'medio', h: 12 } } }, 30);
        expect(r[0].altura).toBe(4);
        expect(r[0].tipo).toBe('medio');
    });
    it('altura padrão da classe quando h ausente', () => {
        const r = relevoDaCena({ obstaculos: { '1_1': { t: 'leve' } } }, 30);
        expect(r[0].metros).toBe(6);
        expect(r[0].altura).toBe(4);
    });
    it('escombros', () => {
        const r = relevoDaCena({ obstaculos: { '2_2': { t: 'escombros' } } }, 30);
        expect(r).toEqual([{ x: 2, y: 2, altura: ALTURA_ESCOMBROS, metros: 0, tipo: 'escombros', forma: 'escombros', variante: 0, nome: 'Escombros' }]);
    });
    it('escombros com "antes" continua só escombros', () => {
        const r = relevoDaCena({ obstaculos: { '2_2': { t: 'escombros', antes: { t: 'duro', h: 20 } } } }, 30);
        expect(r).toHaveLength(1);
        expect(r[0].tipo).toBe('escombros');
    });
    it("'nada' não gera bloco", () => {
        expect(relevoDaCena({ obstaculos: { '1_1': { t: 'nada' } } }, 30)).toEqual([]);
    });
    it('classe desconhecida é ignorada', () => {
        expect(relevoDaCena({ obstaculos: { '1_1': { t: 'xyz', h: 5 } } }, 30)).toEqual([]);
    });
});

describe('relevoDaCena - cenário gerado (3D == 2D)', () => {
    const blocos = relevoDaCena(GERADA, 30);
    const obs = obstaculosDaCena(GERADA);
    it('gera blocos incluindo montanhas', () => {
        expect(blocos.length).toBeGreaterThan(0);
        expect(blocos.some((b) => b.tipo === 'montanha')).toBe(true);
    });
    it('um bloco por obstáculo do 2D, com altura/escala', () => {
        expect(blocos).toHaveLength(obs.size);
        blocos.forEach((b) => {
            const o = obs.get(`${b.x}_${b.y}`);
            expect(o).toBeTruthy();
            expect(b.metros).toBe(o.altura);
            expect(b.altura).toBeCloseTo(o.altura / ESCALA_PADRAO, 10);
            expect(b.nome).toBe(o.nome);
            expect(b.tipo).toBe(o.indestrutivel ? 'montanha' : o.classe);
        });
    });
    it('escala customizada divide igualmente', () => {
        const r = relevoDaCena({ ...GERADA, escala: 3 }, 30);
        r.forEach((b) => expect(b.altura).toBeCloseTo(obs.get(`${b.x}_${b.y}`).altura / 3, 10));
    });
    it('é determinístico', () => {
        expect(relevoDaCena(GERADA, 30)).toEqual(blocos);
    });
    it("'nada' remove obstáculo automático", () => {
        const alvo = blocos[0];
        const cena = { ...GERADA, obstaculos: { [`${alvo.x}_${alvo.y}`]: { t: 'nada' } } };
        const r = relevoDaCena(cena, 30);
        expect(r).toHaveLength(blocos.length - 1);
        expect(r.find((b) => b.x === alvo.x && b.y === alvo.y)).toBeUndefined();
    });
    it('marca manual sobrescreve automático', () => {
        const alvo = blocos[0];
        const cena = { ...GERADA, obstaculos: { [`${alvo.x}_${alvo.y}`]: { t: 'leve', h: 3 } } };
        const b = relevoDaCena(cena, 30).find((x) => x.x === alvo.x && x.y === alvo.y);
        expect(b).toMatchObject({ tipo: 'leve', metros: 3, altura: 2 });
    });
    it('escombros sobre automático: só escombros naquela casa', () => {
        const alvo = blocos[0];
        const cena = { ...GERADA, obstaculos: { [`${alvo.x}_${alvo.y}`]: { t: 'escombros' } } };
        const r = relevoDaCena(cena, 30).filter((x) => x.x === alvo.x && x.y === alvo.y);
        expect(r).toHaveLength(1);
        expect(r[0].tipo).toBe('escombros');
    });
    it('mapSize menor corta blocos fora', () => {
        const r = relevoDaCena(GERADA, 10);
        expect(r.every((b) => b.x < 10 && b.y < 10)).toBe(true);
        expect(r.length).toBeLessThan(blocos.length);
    });
});

describe('relevoDaCena - bordas', () => {
    const cena = { obstaculos: { '1_1': { t: 'duro', h: 6 } } };
    it.each([[null], [undefined]])('cena %s', (c) => expect(relevoDaCena(c, 30)).toEqual([]));
    it.each([[0], [undefined], [-5], [NaN], [null]])('mapSize %s', (m) => expect(relevoDaCena(cena, m)).toEqual([]));
    it('cena vazia', () => expect(relevoDaCena({}, 30)).toEqual([]));
    it('chaves fora do mapa e malformadas', () => {
        const c = { obstaculos: {
            '30_0': { t: 'duro', h: 6 }, '0_30': { t: 'duro', h: 6 }, '-1_2': { t: 'duro', h: 6 },
            'abc': { t: 'duro', h: 6 }, '1_2_3': { t: 'duro', h: 6 }, '1.5_2': { t: 'duro', h: 6 },
            '29_29': { t: 'duro', h: 6 }, '0_0': { t: 'duro', h: 6 },
        } };
        const r = relevoDaCena(c, 30);
        expect(r.map((b) => `${b.x}_${b.y}`).sort()).toEqual(['0_0', '29_29']);
    });
    it('escombros fora/malformados ignorados', () => {
        const c = { obstaculos: { '30_0': { t: 'escombros' }, 'abc': { t: 'escombros' }, '-1_0': { t: 'escombros' }, '5_5': { t: 'escombros' } } };
        expect(relevoDaCena(c, 30).map((b) => `${b.x}_${b.y}`)).toEqual(['5_5']);
    });
    it('marca nula não quebra', () => {
        expect(() => relevoDaCena({ obstaculos: { '1_1': null } }, 30)).not.toThrow();
        expect(relevoDaCena({ obstaculos: { '1_1': null } }, 30)).toEqual([]);
    });
    it('altura absurda é limitada a 1000m', () => {
        const r = relevoDaCena({ obstaculos: { '1_1': { t: 'duro', h: 99999 } } }, 30);
        expect(r[0].metros).toBe(1000);
    });
    it('não muta a cena', () => {
        const c = { obstaculos: { '1_1': { t: 'duro', h: 6 } } };
        const copia = JSON.stringify(c);
        relevoDaCena(c, 30);
        expect(JSON.stringify(c)).toBe(copia);
    });
});

describe('agruparPorForma', () => {
    it.each([[null], [undefined], [[]]])('vazio para %s', (v) => expect(agruparPorForma(v)).toEqual({}));
    it('agrupa e ignora formas desconhecidas / itens nulos', () => {
        const a = { forma: 'pico' }, b = { forma: 'casa' }, c = { forma: 'pico' };
        const g = agruparPorForma([a, b, c, { forma: 'zzz' }, null, undefined, {}]);
        expect(Object.keys(g).sort()).toEqual(['casa', 'pico']);
        expect(g.pico).toEqual([a, c]);
        expect(g.casa).toEqual([b]);
    });
    it('só as formas presentes', () => {
        expect(Object.keys(agruparPorForma([{ forma: 'pico_neve' }, { forma: 'escombros' }])).sort()).toEqual(['escombros', 'pico_neve']);
    });
});

describe('casaDoPonto', () => {
    it('0 e 29.999 e 30', () => {
        expect(casaDoPonto(0, 0, 30)).toEqual({ x: 0, y: 0 });
        expect(casaDoPonto(29.999, 29.999, 30)).toEqual({ x: 29, y: 29 });
        expect(casaDoPonto(30, 0, 30)).toBeNull();
        expect(casaDoPonto(0, 30, 30)).toBeNull();
    });
    it('negativo', () => {
        expect(casaDoPonto(-0.001, 0, 30)).toBeNull();
        expect(casaDoPonto(0, -0.001, 30)).toBeNull();
    });
    it('NaN/Infinity/inválidos', () => {
        expect(casaDoPonto(NaN, 0, 30)).toBeNull();
        expect(casaDoPonto(0, NaN, 30)).toBeNull();
        expect(casaDoPonto(Infinity, 0, 30)).toBeNull();
        expect(casaDoPonto(undefined, 0, 30)).toBeNull();
        expect(casaDoPonto('abc', 0, 30)).toBeNull();
    });
    it('strings numéricas e mapSize inválido', () => {
        expect(casaDoPonto('2.5', '3.5', 30)).toEqual({ x: 2, y: 3 });
        expect(casaDoPonto(0, 0, 0)).toBeNull();
        expect(casaDoPonto(0, 0, undefined)).toBeNull();
    });
    it('fracionário pega a casa certa', () => {
        expect(casaDoPonto(4.5, 7.2, 10)).toEqual({ x: 4, y: 7 });
    });
});

describe('relevoDaCena - chaves com partes vazias', () => {
    it("chaves '_', '1_' e '_2' são ignoradas (não viram casa 0_0)", () => {
        const r = relevoDaCena({ obstaculos: { '_': { t: 'duro', h: 6 }, '1_': { t: 'duro', h: 6 }, '_2': { t: 'escombros' } } }, 30);
        expect(r).toEqual([]);
    });
});
