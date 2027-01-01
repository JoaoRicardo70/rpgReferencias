import { describe, it, expect } from 'vitest';
import {
    percentualDeCura, converterEfeitoDeCura, converterListaDeCura, fatorDaCuraPercentual, textoCuraPercentual, LIMITE_CURA_PCT,
} from './curaPercentual';

const novo = (valor, extra = {}) => ({ atributo: 'vida', propriedade: 'cura_percentual', valor, ...extra });
const antigo = (valor, extra = {}) => ({ atributo: 'vida', propriedade: 'efetividade_cura', valor, ...extra });

describe('percentualDeCura', () => {
    it('novo, antigo, vírgula e caixa alta', () => {
        expect(percentualDeCura(novo(300))).toBe(300);
        expect(percentualDeCura(novo('-50'))).toBe(-50);
        expect(percentualDeCura(antigo(0.5))).toBe(50);
        expect(percentualDeCura(antigo(31))).toBe(3100);
        expect(percentualDeCura(antigo('0,5'))).toBe(50);
        expect(percentualDeCura(novo('12,5'))).toBe(12.5);
        expect(percentualDeCura({ propriedade: 'CURA_PERCENTUAL', valor: 10 })).toBe(10);
    });
    it('não cura → null', () => {
        [null, undefined, 'x', 5, {}, { propriedade: 'base', valor: 5 }, { propriedade: 'cura_reduzida', valor: 0.5 }]
            .forEach((e) => expect(percentualDeCura(e)).toBeNull());
    });
    it('valor lixo → 0', () => {
        ['abc', '', null, undefined, NaN, Infinity, {}].forEach((v) => {
            expect(percentualDeCura(novo(v))).toBe(0);
            expect(percentualDeCura(antigo(v))).toBe(0);
        });
    });
    it('limita a ±1.000.000', () => {
        expect(LIMITE_CURA_PCT).toBe(1000000);
        expect(percentualDeCura(novo(1e12))).toBe(1000000);
        expect(percentualDeCura(novo(-1e12))).toBe(-1000000);
        expect(percentualDeCura(antigo(1e9))).toBe(1000000);
    });
});

describe('converterEfeitoDeCura', () => {
    it('antigo vira novo com a mesma cura final, sem mutar', () => {
        const e = antigo('0,5', { nome: 'X', quando: 'em_combate' });
        const c = converterEfeitoDeCura(e);
        expect(c).toEqual({ atributo: 'vida', propriedade: 'cura_percentual', valor: 50, nome: 'X', quando: 'em_combate' });
        expect(e.propriedade).toBe('efetividade_cura');
        expect(percentualDeCura(c)).toBe(percentualDeCura(e));
        expect(converterEfeitoDeCura(c)).toBe(c);
    });
    it('escalas têm o fator x100', () => {
        const c = converterEfeitoDeCura(antigo(1, {
            escalaContador: { contadorId: 'c1', fator: 0.1 }, escalaAliados: { fator: '0.25', filtro: 'raca=x' }, escalaMovimento: { fator: 0.05, max: 6 },
        }));
        expect(c.escalaContador).toEqual({ contadorId: 'c1', fator: 10 });
        expect(c.escalaAliados).toEqual({ fator: 25, filtro: 'raca=x' });
        expect(c.escalaMovimento).toEqual({ fator: 5, max: 6 });
    });
    it('valor antigo inválido e efeito não-cura voltam o mesmo objeto', () => {
        const inv = antigo('abc');
        expect(converterEfeitoDeCura(inv)).toBe(inv);
        const outro = { atributo: 'forca', propriedade: 'base', valor: 3 };
        expect(converterEfeitoDeCura(outro)).toBe(outro);
        expect(converterEfeitoDeCura(null)).toBeNull();
    });
    it('lista: mesma referência quando nada muda', () => {
        const l = [novo(10), { propriedade: 'base', valor: 1 }];
        expect(converterListaDeCura(l)).toBe(l);
        expect(converterListaDeCura(undefined)).toBeUndefined();
        const m = [l[1], antigo(1)];
        const r = converterListaDeCura(m);
        expect(r).not.toBe(m);
        expect(r[0]).toBe(l[1]);
        expect(r[1].valor).toBe(100);
    });
});

describe('fator e texto', () => {
    it('fator com piso 0', () => {
        expect(fatorDaCuraPercentual(3100)).toBe(32);
        expect(fatorDaCuraPercentual(-50)).toBe(0.5);
        expect(fatorDaCuraPercentual(-500)).toBe(0);
        expect(fatorDaCuraPercentual(undefined)).toBe(1);
    });
    it('texto', () => {
        expect(textoCuraPercentual(3100)).toBe('+3.100% (x32)');
        expect(textoCuraPercentual(-50)).toBe('-50% (x0,5)');
        expect(textoCuraPercentual(0)).toBe('+0%');
        expect(textoCuraPercentual(300)).toBe('+300% (x4)');
        expect(textoCuraPercentual(-200)).toBe('-200% (x0)');
    });
});
