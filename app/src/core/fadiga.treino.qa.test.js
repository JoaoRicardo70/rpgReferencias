import { describe, it, expect } from 'vitest';
import { calcularGanhoFadigaDinamico } from './fadiga';
import { fichaPadrao } from '../stores/useStore';

const forma = (id, maestria, ativa = true, extra = {}) => ({ id, nome: `Forma ${id}`, categoria: 'forma', ativa, maestria, efeitos: [], efeitosPassivos: [], ...extra });
const treino = (ids, feito, id = 't') => ({ id, itens: ids.map(i => ({ id: String(i), inicial: 0 })), meta: 100, feito });
const fichaDe = (poderes, treinos, supressaoPoder = 70) => ({ ...JSON.parse(JSON.stringify(fichaPadrao)), poderes, supressaoPoder, ...(treinos ? { treinos } : {}) });
const ganho = (f) => calcularGanhoFadigaDinamico(f, { incluirEsforcoPoder: true });
const duas = () => [forma(1, 40), forma(2, 20)]; // média 30, Poder em 70%

describe('Fadiga com treino', () => {
    const base = ganho(fichaDe(duas()));
    it('sem treino há ganho; treinos vazios ou alheios não mudam nada', () => {
        expect(base).toBeGreaterThan(0);
        expect(ganho(fichaDe(duas(), []))).toBeCloseTo(base, 8);
        expect(ganho(fichaDe(duas(), [treino([7, 8], 100)]))).toBeCloseTo(base, 8);
    });
    it('Sincronia 50 maior que a média 30: fator de Poder cai de 40/70 para 20/50 (x0,7)', () => {
        expect(ganho(fichaDe(duas(), [treino([1, 2], 50)]))).toBeCloseTo(base * 0.7, 8);
    });
    it('Sincronia menor que a média não piora', () => {
        expect(ganho(fichaDe(duas(), [treino([1, 2], 10)]))).toBeCloseTo(base, 8);
    });
    it('Sincronia 100 zera o ganho', () => {
        expect(ganho(fichaDe(duas(), [treino([1, 2], 100)]))).toBe(0);
    });
    it('uma Forma só ligada não usa a Sincronia', () => {
        const poderes = () => [forma(1, 40), forma(2, 20, false)];
        expect(ganho(fichaDe(poderes(), [treino([1, 2], 100)]))).toBeCloseTo(ganho(fichaDe(poderes())), 8);
    });
    it('três Formas com treino de duas não usa; treino das três usa', () => {
        const tres = () => [forma(1, 30), forma(2, 30), forma(3, 30)];
        const sem = ganho(fichaDe(tres()));
        expect(ganho(fichaDe(tres(), [treino([1, 2], 100)]))).toBeCloseTo(sem, 8);
        expect(ganho(fichaDe(tres(), [treino([1, 2, 3], 100)]))).toBe(0);
    });
    it('Forma com um Poder treinado junto: não há Sincronia', () => {
        const poderes = () => [forma(1, 40), forma(2, 20, true, { categoria: 'poder' })];
        expect(ganho(fichaDe(poderes(), [treino([1, 2], 100)]))).toBeCloseTo(ganho(fichaDe(poderes())), 8);
    });
    it('Fusão como um dos itens, junto de outra Forma ligada', () => {
        const poderes = () => [forma(9, 40, true, { fusao: { origens: [{ id: '1' }, { id: '2' }], perfeita: true } }), forma(3, 20), forma(1, 100, false), forma(2, 100, false)];
        const sem = ganho(fichaDe(poderes()));
        expect(ganho(fichaDe(poderes(), [treino([9, 3], 50)]))).toBeCloseTo(sem * 0.7, 8);
    });
});
