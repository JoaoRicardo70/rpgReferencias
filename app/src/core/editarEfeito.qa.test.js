import { describe, it, expect } from 'vitest';
import { editarValorDoEfeito, comPontoDecimal, trocarEfeito } from './editarEfeito';

const e = (extra = {}) => ({ nome: 'Aura', atributo: 'forca', propriedade: 'base', valor: '10', ...extra });
const valor = (efeito, txt) => editarValorDoEfeito(efeito, txt).efeito?.valor;

describe('editarValorDoEfeito', () => {
    it.each([['2,5', '2.5'], ['  7  ', '7'], ['-3', '-3'], ['+4', '4'], ['-0,5', '-0.5'], [',5', '0.5'], ['0', '0'], ['5,0', '5'], ['007', '7']])('%j grava %j', (txt, esperado) => {
        expect(valor(e(), txt)).toBe(esperado);
    });
    it.each(['', '   ', 'abc', '10x', '1.234,5', '2,5,1', 'NaN', 'Infinity', '--2', '20d6'])('%j e recusado', (txt) => {
        const r = editarValorDoEfeito(e(), txt);
        expect(r.erro).toBeTruthy();
        expect(r.efeito).toBeUndefined();
    });
    it('"0x10": recusa ou grava o numero decimal equivalente, nunca o texto hexadecimal', () => {
        const r = editarValorDoEfeito(e(), '0x10');
        if (!r.erro) expect(r.efeito.valor).toBe('16');
    });
    it('null/undefined/efeito invalido', () => {
        expect(editarValorDoEfeito(e(), null).erro).toBeTruthy();
        expect(editarValorDoEfeito(e(), undefined).erro).toBeTruthy();
        expect(editarValorDoEfeito(null, '1').erro).toBeTruthy();
        expect(editarValorDoEfeito('x', '1').erro).toBeTruthy();
    });
    it('preserva o tipo numero x texto', () => {
        expect(valor(e({ valor: 10 }), '2,5')).toBe(2.5);
        expect(valor(e({ valor: '10' }), '2,5')).toBe('2.5');
    });
    it('dano_dados', () => {
        const d = e({ atributo: 'dano_dados', valor: '10d6' });
        expect(valor(d, ' 20d6 ')).toBe('20d6');
        ['20', 'd', '0d6', '2d0', 'abc', '', '2000d6'].forEach(t => expect(editarValorDoEfeito(d, t).erro, t).toBeTruthy());
    });
    it('preserva os demais campos e nao muta o original', () => {
        const orig = e({ quando: 'em_combate', escopo: 'fogo', escalaContador: { contadorId: 'x', fator: 2 }, escalaMovimento: { fator: 1, max: 3 }, escalaAliados: { fator: 1 }, valeParaAliados: true });
        const copia = structuredClone(orig);
        const r = editarValorDoEfeito(orig, '33');
        expect(r.efeito).toEqual({ ...copia, valor: '33' });
        expect(r.efeito).not.toBe(orig);
        expect(orig).toEqual(copia);
    });
    it('mesmas travas da criacao', () => {
        expect(editarValorDoEfeito(e({ valeParaInimigos: true, valor: '-4' }), '4').erro).toBeTruthy();
        expect(editarValorDoEfeito(e({ valeParaInimigos: true, valor: '-4' }), '0').erro).toBeTruthy();
        expect(valor(e({ valeParaInimigos: true, valor: '-4' }), '-2,5')).toBe('-2.5');
        expect(editarValorDoEfeito(e({ atributo: 'reducao_dano_fixa' }), '0').erro).toBeTruthy();
        expect(editarValorDoEfeito(e({ atributo: 'elemento_no_corpo' }), '0').erro).toBeTruthy();
        expect(editarValorDoEfeito(e({ atributo: 'dominio_elemental' }), '0').erro).toBeTruthy();
        expect(valor(e({ atributo: 'dominio_elemental', escalaContador: { contadorId: 'a', fator: 1 } }), '0')).toBe('0');
    });
});

describe('comPontoDecimal e trocarEfeito', () => {
    it('so converte numero com virgula', () => {
        expect(comPontoDecimal('2,5')).toBe('2.5');
        expect(comPontoDecimal(' -1,25 ')).toBe('-1.25');
        ['abc,1', '1,2,3', '20d6', '', '5'].forEach(t => expect(comPontoDecimal(t)).toBe(t));
        expect(comPontoDecimal(7)).toBe(7);
        expect(comPontoDecimal(undefined)).toBe(undefined);
    });
    it('troca so a posicao, sem mutar', () => {
        const l = [{ a: 1 }, { a: 2 }];
        const r = trocarEfeito(l, 1, { a: 9 });
        expect(r).toEqual([{ a: 1 }, { a: 9 }]);
        expect(l).toEqual([{ a: 1 }, { a: 2 }]);
        expect(r[0]).toBe(l[0]);
        expect(trocarEfeito(undefined, 0, {})).toEqual([]);
        expect(trocarEfeito(l, 9, { a: 0 })).toEqual(l);
    });
});
