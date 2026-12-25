import { describe, it, expect } from 'vitest';
import { instintoContraGolpe, instintoAgeIncapacitado, forcaDoInstinto } from './instintoSuperior';

const ef = (atributo, valor = 1, extra = {}) => ({ atributo, propriedade: 'base', valor, ...extra });
const def = (efeitos, estados, extra = {}) => ({ passivas: [{ nome: 'Dom', efeitos }], condicoes: estados.map(([id, stacks = 1]) => ({ id, stacks })), poderes: [], inventario: [], ...extra });
const base = ef('instinto_superior', 2);
const especial = ef('instinto_incapacitado');

describe('instinto_incapacitado', () => {
    it.each([[[['imobilizado']]], [[['incapacitado']]], [[['petrificado', 4]]], [[['paralisado']]]])('%j: sem o efeito fica preso, com o efeito age', (estados) => {
        expect(instintoContraGolpe({ fichaDefensor: def([base], estados) })).toEqual({ desvantagens: 0, vencido: 'preso' });
        expect(instintoContraGolpe({ fichaDefensor: def([base, especial], estados) })).toEqual({ desvantagens: 2, vencido: '' });
    });
    it('sozinho não cria Instinto', () => {
        expect(instintoContraGolpe({ fichaDefensor: def([especial], [['incapacitado']]) })).toEqual({ desvantagens: 0, vencido: '' });
    });
    it('as outras formas de vencer continuam valendo', () => {
        const d = def([base, especial], [['incapacitado']]);
        expect(instintoContraGolpe({ fichaDefensor: d, fichaAtacante: def([ef('engana_instinto')], []) }).vencido).toBe('engana');
        expect(instintoContraGolpe({ fichaDefensor: d, atacanteMuitoSuperior: () => true }).vencido).toBe('poder');
    });
    it('quando: em_combate é respeitado', () => {
        const f = (iniciativa) => def([base, ef('instinto_incapacitado', 1, { quando: 'em_combate' })], [['imobilizado']], { iniciativa });
        expect(instintoAgeIncapacitado(f(0))).toBe(false);
        expect(instintoAgeIncapacitado(f(10))).toBe(true);
    });
    it.each([null, undefined, {}])('ficha %j: não age e não tem força', (f) => {
        expect(instintoAgeIncapacitado(f)).toBe(false);
        expect(forcaDoInstinto(f)).toBe(0);
    });
});
