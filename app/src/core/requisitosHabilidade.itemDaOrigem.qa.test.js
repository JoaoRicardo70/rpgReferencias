import { describe, it, expect } from 'vitest';
import { itemDaOrigem } from './requisitosHabilidade';

const ficha = {
    poderes: [{ id: 1, nome: 'Alfa' }],
    ataquesElementais: [{ id: 'a', nome: 'Raio' }],
    inventario: [{ id: 5, tipo: 'arma', nome: 'Espada' }],
    seresSelados: [{ id: 'p1', nome: 'Fenix' }],
};

describe('itemDaOrigem', () => {
    it('poder e tecnica', () => {
        expect(itemDaOrigem(ficha, { tipo: 'poder', id: 1 })).toEqual({ tipo: 'poder', item: ficha.poderes[0] });
        expect(itemDaOrigem(ficha, { tipo: 'tecnica', id: 'a' })).toEqual({ tipo: 'tecnica', item: ficha.ataquesElementais[0] });
    });
    it('acha pelo nome quando o id não bate', () => {
        expect(itemDaOrigem(ficha, { tipo: 'poder', id: 999, nome: 'Alfa' })?.item).toBe(ficha.poderes[0]);
    });
    it.each([
        ['arma', { tipo: 'arma', id: 5 }], ['arma espiritual', { tipo: 'armaEspiritual' }], ['pacto', { tipo: 'pacto', id: 'p1' }],
        ['ausente', { tipo: 'poder', id: 404 }], ['tipo inválido', { tipo: 'x', id: 1 }], ['null', null], ['undefined', undefined], ['string', 'poder:1'],
    ])('%s -> null', (_, o) => expect(itemDaOrigem(ficha, o)).toBeNull());
    it('ficha ausente -> null', () => expect(itemDaOrigem(null, { tipo: 'poder', id: 1 })).toBeNull());
});
