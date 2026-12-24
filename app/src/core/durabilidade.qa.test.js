import { describe, it, expect } from 'vitest';
import { normalizarDurabilidade, itemQuebrado, danificarItem, consertarItem, LIMITE_DURABILIDADE } from './durabilidade';

describe('durabilidade', () => {
    it.each([[null], [undefined], [5], [{}], [{ max: 0 }], [{ max: -1 }], [{ max: 'x' }], [{ max: '' }], [{ max: Infinity }]])('sem durabilidade: %o', (b) => expect(normalizarDurabilidade(b)).toBeNull());
    it('normaliza e limita', () => {
        expect(normalizarDurabilidade({ max: '10.9' })).toEqual({ max: 10, atual: 10 });
        expect(normalizarDurabilidade({ max: 10, atual: 50 })).toEqual({ max: 10, atual: 10 });
        expect(normalizarDurabilidade({ max: 10, atual: -3 })).toEqual({ max: 10, atual: 0 });
        expect(normalizarDurabilidade({ max: 10, atual: 'x' })).toEqual({ max: 10, atual: 10 });
        expect(normalizarDurabilidade({ max: 1e20 }).max).toBe(LIMITE_DURABILIDADE);
    });
    it('dano parcial e quebra: desequipa e limpa forma', () => {
        const i = { equipado: true, formaAtivaId: 'a', configAtivaId: 'b', durabilidade: { max: 10 } };
        expect(danificarItem(i, 4)).toEqual({ quebrou: false, restam: 6 });
        expect(i.equipado).toBe(true);
        expect(danificarItem(i, 100)).toEqual({ quebrou: true, restam: 0 });
        expect(i).toMatchObject({ equipado: false, formaAtivaId: null, configAtivaId: null, durabilidade: { max: 10, atual: 0 } });
        expect(itemQuebrado(i)).toBe(true);
        expect(danificarItem(i, 5)).toBeNull();
    });
    it.each([[0], [-5], [0.5], ['x'], [undefined], [NaN]])('dano invalido %s nao muda', (d) => {
        const i = { durabilidade: { max: 10, atual: 7 } };
        expect(danificarItem(i, d)).toBeNull();
        expect(i.durabilidade.atual).toBe(7);
    });
    it('item sem o campo nunca quebra', () => {
        const i = { equipado: true };
        expect(danificarItem(i, 1e9)).toBeNull();
        expect(itemQuebrado(i)).toBe(false);
        expect(itemQuebrado(null)).toBe(false);
        expect(consertarItem(i)).toBe(false);
        expect(i).toEqual({ equipado: true });
    });
    it('consertar volta ao maximo sem reequipar', () => {
        const i = { equipado: false, durabilidade: { max: 10, atual: 0 } };
        expect(consertarItem(i)).toBe(true);
        expect(i).toEqual({ equipado: false, durabilidade: { max: 10, atual: 10 } });
    });
});
