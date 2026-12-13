import { describe, it, expect } from 'vitest';
import { novoIdDescricao, novaDescricao } from './descricaoAtaque';

describe('novoIdDescricao', () => {
    it('formato tempo_contador_sorteio em base 36', () => {
        expect(novoIdDescricao()).toMatch(/^[0-9a-z]+_\d+_[0-9a-z]{1,2}$/);
    });
    it('5000 ids seguidos (mesmo milissegundo) são únicos', () => {
        const ids = new Set(Array.from({ length: 5000 }, () => novoIdDescricao()));
        expect(ids.size).toBe(5000);
    });
    it('o contador cresce a cada chamada', () => {
        const c = (id) => Number(id.split('_')[1]);
        const a = novoIdDescricao(); const b = novoIdDescricao();
        expect(c(b)).toBe(c(a) + 1);
    });
    it('ids não têm caracteres proibidos em keys do Firebase', () => {
        expect(novoIdDescricao()).not.toMatch(/[.#$[\]/]/);
        expect(novaDescricao('x').id).toMatch(/_/);
    });
});
