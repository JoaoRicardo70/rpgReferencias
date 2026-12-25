import { describe, it, expect } from 'vitest';
import { custoDeConcentrar } from './concentrar';

const ef = (atributo, valor = 1, extra = {}) => ({ atributo, propriedade: 'base', valor, ...extra });
const com = (efeitos, extra = {}) => ({ passivas: [{ nome: 'Dom', efeitos }], poderes: [], inventario: [], ...extra });
const ACAO = { tipo: 'padrao', rotulo: 'Ação' };
const BONUS = { tipo: 'bonus', rotulo: 'Ação Bônus' };
const LIVRE = { tipo: null, rotulo: 'Ação Livre' };

describe('custoDeConcentrar', () => {
    it.each([['sem efeito', com([])], ['ficha vazia', {}], ['ficha nula', null], ['ficha indefinida', undefined], ['poderes e passivas fora do padrão', { poderes: null, passivas: [null] }]])('%s: custa 1 Ação', (_, f) => {
        expect(custoDeConcentrar(f)).toEqual(ACAO);
    });
    it('concentrar_bonus: Ação Bônus', () => expect(custoDeConcentrar(com([ef('concentrar_bonus')]))).toEqual(BONUS));
    it('concentrar_livre: Ação Livre', () => expect(custoDeConcentrar(com([ef('concentrar_livre')]))).toEqual(LIVRE));
    it('com os dois vale o livre, em qualquer ordem', () => {
        expect(custoDeConcentrar(com([ef('concentrar_bonus'), ef('concentrar_livre')]))).toEqual(LIVRE);
        expect(custoDeConcentrar(com([ef('concentrar_livre'), ef('concentrar_bonus')]))).toEqual(LIVRE);
    });
    it.each([0, -1, '', 'abc', null])('valor %j não liga o efeito', (v) => {
        expect(custoDeConcentrar(com([ef('concentrar_livre', v)]))).toEqual(ACAO);
    });
    it('efeito de Poder desligado não vale; ligado vale', () => {
        const poder = (ativa) => ({ poderes: [{ id: 'p', nome: 'Calma', ativa, efeitos: [ef('concentrar_bonus')], efeitosPassivos: [] }] });
        expect(custoDeConcentrar(poder(false))).toEqual(ACAO);
        expect(custoDeConcentrar(poder(true))).toEqual(BONUS);
    });
    it('quando: em_combate só vale com iniciativa ativa', () => {
        const f = (iniciativa) => com([ef('concentrar_livre', 1, { quando: 'em_combate' })], { iniciativa });
        expect(custoDeConcentrar(f(0))).toEqual(ACAO);
        expect(custoDeConcentrar(f(15))).toEqual(LIVRE);
    });
    it('livre condicional fora da condição cai no bônus', () => {
        expect(custoDeConcentrar(com([ef('concentrar_bonus'), ef('concentrar_livre', 1, { quando: 'em_combate' })]))).toEqual(BONUS);
    });
});
