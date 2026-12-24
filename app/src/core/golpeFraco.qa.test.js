import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { normalizarMecanica, trocarCatalogoDaMesa } from './estadosDaMesa';
import { descreverEfeitoNovo } from './estadosNovos';
import { fatorDosEstadosNoGolpe, fatorPoderDoGolpe } from './poderDoGolpe';

beforeEach(() => {
    trocarCatalogoDaMesa({
        cond_fraco: { nome: 'Fraco', mecanica: { golpeFraco: 20 } },
        cond_circuito: { nome: 'Circuito', mecanica: { golpeFraco: 30, golpeFracoEnergia: 'mana' } },
        cond_marca: { nome: 'Marca', mecanica: {} },
    });
});
afterAll(() => trocarCatalogoDaMesa({}));
const com = (...condicoes) => ({ condicoes: condicoes.map(([id, stacks]) => ({ id, stacks })), poderes: [], inventario: [], passivas: [] });
const poder = (valor) => [{ id: 'p', nome: 'P', ativa: true, efeitos: [{ atributo: 'poder_do_golpe', propriedade: 'base', valor }] }];

describe('normalizarMecanica golpeFraco', () => {
    it('limita e valida', () => {
        expect(normalizarMecanica({ golpeFraco: '25.9', golpeFracoEnergia: 'aura' })).toEqual({ golpeFraco: 25, golpeFracoEnergia: 'aura' });
        expect(normalizarMecanica({ golpeFraco: 500 })).toEqual({ golpeFraco: 100 });
        expect(normalizarMecanica({ golpeFraco: 10, golpeFracoEnergia: 'vida' })).toEqual({ golpeFraco: 10 });
        [0, -5, 'x', '', null, undefined, NaN].forEach(v => expect(normalizarMecanica({ golpeFraco: v, golpeFracoEnergia: 'mana' })).toEqual({}));
    });
});

describe('descreverEfeitoNovo', () => {
    it('descreve por carga, com energia, e nunca passa de 100%', () => {
        expect(descreverEfeitoNovo('cond_fraco', 2)).toContain('golpes com 40% menos Poder');
        expect(descreverEfeitoNovo('cond_circuito', 1)).toContain('golpes com mana com 30% menos Poder');
        expect(descreverEfeitoNovo('cond_fraco', 6)).toContain('golpes com 100% menos Poder');
        expect(descreverEfeitoNovo('cond_marca', 1) || '').not.toContain('menos Poder');
    });
});

describe('fator no golpe', () => {
    it('por carga, com e sem a energia', () => {
        expect(fatorDosEstadosNoGolpe(com(['cond_fraco', 2]), [])).toBeCloseTo(0.6);
        expect(fatorDosEstadosNoGolpe(com(['cond_circuito', 2]), ['mana'])).toBeCloseTo(0.4);
        expect(fatorDosEstadosNoGolpe(com(['cond_circuito', 2]), ['aura', 'corpo'])).toBe(1);
        expect(fatorDosEstadosNoGolpe(com(['cond_circuito', 2]))).toBe(1);
        expect(fatorDosEstadosNoGolpe(com(['cond_marca', 3]), ['mana'])).toBe(1);
        expect(fatorDosEstadosNoGolpe(null, ['mana'])).toBe(1);
    });
    it('nunca negativo', () => {
        expect(fatorDosEstadosNoGolpe(com(['cond_fraco', 6]), [])).toBe(0);
        expect(fatorPoderDoGolpe({ ...com(['cond_fraco', 6]), poderes: poder(100) }, {})).toBe(0);
    });
    it('combina com poder_do_golpe (multiplica)', () => {
        const f = { ...com(['cond_fraco', 1]), poderes: poder(100) };
        expect(fatorPoderDoGolpe(f, { energias: [] })).toBeCloseTo(1.6);
        expect(fatorPoderDoGolpe(com(['cond_fraco', 1]), { energias: [] })).toBeCloseTo(0.8);
    });
    it('energias do golpe valem mais que as declaradas; sem golpe = 1', () => {
        const f = { ...com(['cond_circuito', 1]), ataqueConfig: { armaEnergiaCombustao: 'mana', armaPercEnergia: 10 } };
        expect(fatorPoderDoGolpe(f, { energias: [] })).toBe(1);
        expect(fatorPoderDoGolpe(f, { energias: ['mana'] })).toBeCloseTo(0.7);
        expect(fatorPoderDoGolpe(f, null)).toBe(1);
    });
});
