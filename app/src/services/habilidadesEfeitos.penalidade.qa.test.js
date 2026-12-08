import { describe, it, expect } from 'vitest';
import { habilidadeAgride } from './habilidadesEfeitos';

const comBonus = (propriedade, valor) => ({ suporte: { buffs: [{ atributo: 'forca', propriedade, valor }] } });

describe('habilidadeAgride', () => {
    it.each([
        ['base', -5, true], ['base', 5, false], ['base', 0.5, false],
        ['munico', 0.5, true], ['mgeral', 0.5, true], ['mformas', 2, false], ['mbase', 1, false],
    ])('bônus %s %j -> %j', (propriedade, valor, esperado) => {
        expect(habilidadeAgride(comBonus(propriedade, valor))).toBe(esperado);
    });
    it('dano e estado agridem; cura não', () => {
        expect(habilidadeAgride({ dano: { valor: '10' } })).toBe(true);
        expect(habilidadeAgride({ estados: [{ id: 'lento', stacks: 1 }] })).toBe(true);
        expect(habilidadeAgride({ suporte: { cura: { fixo: 10 }, buffs: [] } })).toBe(false);
    });
});
