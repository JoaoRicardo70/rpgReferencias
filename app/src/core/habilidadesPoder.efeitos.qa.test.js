import { describe, it, expect } from 'vitest';
import {
    normalizarValorDano, normalizarDano, rolarDanoDaHabilidade, normalizarHabilidade, temEfeitosAutomaticos,
    precisaDeAlvos, maximoDeAlvos, descreverLimites, LIMITE_DANO_FIXO, LIMITE_ALVOS_HABILIDADE,
} from './habilidadesPoder';

const base = (extra = {}) => ({ id: 'h1', nome: 'Rajada', tipo: 'acao', ...extra });
const bonus = (valor) => ({ atributo: 'forca', propriedade: 'base', valor });

describe('normalizarValorDano', () => {
    it.each([
        ['4d10+20', '4d10+20'], [' 4D10 + 20 ', '4d10+20'], ['d6', '1d6'], ['300', '300'], [300, '300'],
        ['1.000', '1000'], ['12.500.000', '12500000'], ['1.000,9', '1000'], ['2,7', '2'], ['2.7', '2'],
    ])('%j -> %j', (entrada, saida) => expect(normalizarValorDano(entrada)).toBe(saida));

    it.each([[''], ['   '], [null], [undefined], ['0'], ['0,5'], ['-5'], ['abc'], ['4d10-2'], ['1000d6'], ['0d6'], ['1d1'], ['10 golpes'], [{}], [NaN], [Infinity]])(
        'recusa %j', (v) => expect(normalizarValorDano(v)).toBe(''));

    it('limita o dano fixo', () => {
        expect(normalizarValorDano('9999999999999')).toBe(String(LIMITE_DANO_FIXO));
    });
});

describe('normalizarDano / rolarDanoDaHabilidade', () => {
    it('limpa campos e nao deixa undefined', () => {
        expect(normalizarDano({ valor: '300', elemento: '  ', tiposDano: ['nada'], verdadeiro: 'sim' })).toEqual({ valor: '300' });
        expect(normalizarDano({ valor: '1.000', elemento: ' Fogo ', tiposDano: ['cortante'], verdadeiro: true }))
            .toEqual({ valor: '1000', elemento: 'Fogo', tiposDano: ['cortante'], verdadeiro: true });
        expect(normalizarDano(null)).toBeNull();
        expect(normalizarDano({ valor: 'x' })).toBeNull();
    });
    it('dado usa o rng; fixo entra como esta', () => {
        expect(rolarDanoDaHabilidade({ valor: '4d10+20' }, () => 0)).toEqual({ total: 24, texto: '4d10+20 = 24', ehDado: false });
        expect(rolarDanoDaHabilidade({ valor: '4d10+20', proporcional: true }, () => 0).ehDado).toBe(true);
        expect(rolarDanoDaHabilidade({ valor: '4d10+20' }, () => 0.999)).toMatchObject({ total: 60 });
        expect(rolarDanoDaHabilidade({ valor: '1.000' })).toEqual({ total: 1000, texto: '1000', ehDado: false });
        expect(rolarDanoDaHabilidade({ valor: '' })).toBeNull();
        expect(rolarDanoDaHabilidade(null)).toBeNull();
    });
});

describe('normalizarHabilidade com efeitos', () => {
    it('sem efeitos nao grava alvo nem campos de efeito', () => {
        const h = normalizarHabilidade(base({ alvo: 'varios', maxAlvos: 3, suporteEmMim: true, dano: { valor: '' }, estados: [], suporte: { cura: { dadosQtd: 0, dadosFaces: 8 }, buffs: [] } }));
        ['alvo', 'maxAlvos', 'suporteEmMim', 'dano', 'estados', 'suporte'].forEach(k => expect(h).not.toHaveProperty(k));
        expect(temEfeitosAutomaticos(h)).toBe(false);
    });
    it('estados perdem apenasCritico e mantem teste e duracao', () => {
        const h = normalizarHabilidade(base({ estados: [{ id: 'sangrando', stacks: 2, apenasCritico: true, teste: { atributo: 'forca', cd: 12 }, duracao: 3 }, { id: 'nao_existe' }] }));
        expect(h.estados).toEqual([{ id: 'sangrando', stacks: 2, teste: { atributo: 'forca', cd: 12 }, duracao: 3 }]);
        expect(h.alvo).toBe('um');
    });
    it('suporte forca uso, sem custo e sem Acao; aceita bonus negativo', () => {
        const h = normalizarHabilidade(base({ suporte: { modo: 'passivo', custoPercentual: 50, acao: 'padrao', buffs: [bonus(-3)] } }));
        expect(h.suporte).toMatchObject({ modo: 'uso', custoPercentual: 0, acao: 'nenhuma', buffs: [{ valor: -3 }] });
    });
    it('passiva descarta todos os efeitos', () => {
        const h = normalizarHabilidade(base({ tipo: 'passiva', dano: { valor: '10' }, estados: [{ id: 'sangrando' }], suporte: { buffs: [bonus(1)] }, alvo: 'um' }));
        ['alvo', 'dano', 'estados', 'suporte'].forEach(k => expect(h).not.toHaveProperty(k));
    });
    it.each([['varios', 3, 3], ['varios', 99, LIMITE_ALVOS_HABILIDADE], ['varios', 0, 3], ['varios', -2, 1], ['varios', 2.9, 2]])(
        'alvo %s com maxAlvos %j -> %j', (alvo, maxAlvos, esperado) => {
            expect(normalizarHabilidade(base({ alvo, maxAlvos, dano: { valor: '1' } })).maxAlvos).toBe(esperado);
        });
    it('alvo invalido vira "um"; suporteEmMim so com suporte; e idempotente', () => {
        const a = normalizarHabilidade(base({ alvo: 'mundo', dano: { valor: '1' }, suporteEmMim: true }));
        expect(a.alvo).toBe('um');
        expect(a).not.toHaveProperty('suporteEmMim');
        const b = normalizarHabilidade(base({ alvo: 'varios', maxAlvos: 4, dano: { valor: '4d6' }, estados: [{ id: 'lento' }], suporte: { cura: { fixo: 10 }, buffs: [bonus(2)], duracaoModo: 'combate' }, suporteEmMim: true }));
        expect(normalizarHabilidade(b)).toEqual(b);
        expect(JSON.stringify(b)).not.toContain('undefined');
    });
});

describe('precisaDeAlvos / maximoDeAlvos / selos', () => {
    it.each([
        ['dano em um', { alvo: 'um', dano: { valor: '1' } }, true],
        ['dano em si', { alvo: 'si', dano: { valor: '1' } }, false],
        ['suporte no alvo', { alvo: 'um', suporte: {} }, true],
        ['suporte em mim', { alvo: 'um', suporte: {}, suporteEmMim: true }, false],
        ['suporte em mim + dano', { alvo: 'um', suporte: {}, suporteEmMim: true, dano: { valor: '1' } }, true],
        ['sem efeito', { alvo: 'um' }, false],
        ['passiva', { tipo: 'passiva', alvo: 'um', dano: { valor: '1' } }, false],
    ])('%s', (_n, h, esperado) => expect(precisaDeAlvos(h)).toBe(esperado));

    it('maximo', () => {
        expect(maximoDeAlvos(null)).toBe(1);
        expect(maximoDeAlvos({ alvo: 'um', maxAlvos: 5 })).toBe(1);
        expect(maximoDeAlvos({ alvo: 'varios' })).toBe(LIMITE_ALVOS_HABILIDADE);
        expect(maximoDeAlvos({ alvo: 'varios', maxAlvos: 4 })).toBe(4);
    });
    it('selos dos efeitos', () => {
        const h = normalizarHabilidade(base({ dano: { valor: '4d10+20' }, estados: [{ id: 'lento' }], suporte: { cura: { fixo: 1 } } }));
        expect(descreverLimites({}, { id: 1 }, h)).toEqual(expect.arrayContaining(['💥 4d10+20', '🩸 estado', '✨ cura/escudo/bônus']));
    });
});
