import { describe, it, expect } from 'vitest';
import { efeitosPerfeitos } from './fusaoConta.js';
import { atualizarFusao } from './fusao.js';

const m = (origem, valor, extra = {}) => ({ nome: `E${origem}`, atributo: 'poder_direto', propriedade: 'mformas', valor, origemFusao: origem, ...extra });

describe('fusaoConta: a Perfeita nunca vale menos que a Imperfeita', () => {
    it('1,5 e 1,5 continuam somando (3), porque o produto seria 2,25', () => {
        const lista = [m(1, '1.5'), m(2, '1.5')];
        expect(efeitosPerfeitos(lista)).toEqual(lista);
    });
    it('2 e 2 dão o mesmo dos dois jeitos: nada muda', () => {
        const lista = [m(1, '2'), m(2, '2')];
        expect(efeitosPerfeitos(lista)).toEqual(lista);
    });
    it('2 e 3 multiplicam: 6 contra 5', () => {
        expect(efeitosPerfeitos([m(1, '2'), m(2, '3')]).map(e => e.valor)).toEqual(['6']);
    });
    it('bônus 0,5 e 0,5: 1,5 x 1,5 = 2,25 contra 2', () => {
        expect(efeitosPerfeitos([m(1, '0.5'), m(2, '0.5')]).map(e => e.valor)).toEqual(['2.25']);
    });
});

describe('fusao: Refazer com uma origem que mudou de categoria', () => {
    const ficha = (categoriaA) => ({
        poderes: [
            { id: 1, nome: 'A', categoria: categoriaA, efeitos: [{ nome: '', atributo: 'poder_direto', propriedade: 'mformas', valor: '50' }] },
            { id: 2, nome: 'B', categoria: 'forma', efeitos: [{ nome: '', atributo: 'poder_direto', propriedade: 'mformas', valor: '50' }] },
            { id: 9, nome: 'AB', categoria: 'forma', ativa: false, efeitos: [], fusao: { origens: [{ id: '1', nome: 'A' }, { id: '2', nome: 'B' }], perfeita: false } },
        ],
    });
    it('virou Infinity: a Fusão passa a ser Infinity', () => {
        const f = ficha('infinity');
        expect(atualizarFusao(f, 9)).toBe(true);
        expect(f.poderes[2].categoria).toBe('infinity');
    });
    it('virou Singularidade: recusa e não muda nada', () => {
        const f = ficha('singularidade');
        expect(atualizarFusao(f, 9)).toBe(false);
        expect(f.poderes[2].efeitos).toEqual([]);
    });
});
