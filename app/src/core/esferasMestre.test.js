import { describe, it, expect } from 'vitest';
import { ESFERAS_MESTRE, esferaPorId, proximaEsfera, estaNaCena, entidadesDaCena, alternarTokenOculto } from './esferasMestre';

describe('ESFERAS_MESTRE', () => {
    it('tem 7 esferas com ids unicos, nome e icone', () => {
        expect(ESFERAS_MESTRE).toHaveLength(7);
        expect(new Set(ESFERAS_MESTRE.map(e => e.id)).size).toBe(7);
        ESFERAS_MESTRE.forEach(e => { expect(e.nome).toBeTruthy(); expect(e.icone).toBeTruthy(); });
    });
    it('a ultima esfera e o feed de combate', () => {
        expect(ESFERAS_MESTRE[ESFERAS_MESTRE.length - 1]).toMatchObject({ id: 'feed', nome: 'Feed de combate' });
        expect(esferaPorId('feed').id).toBe('feed');
    });
    it('esferaPorId acha ou devolve null', () => {
        expect(esferaPorId('combate').id).toBe('combate');
        expect(esferaPorId('x')).toBeNull();
        expect(esferaPorId('')).toBeNull();
    });
});

describe('proximaEsfera', () => {
    it('clicar na aberta fecha', () => expect(proximaEsfera('npcs', 'npcs')).toBe(''));
    it('clicar em outra troca', () => expect(proximaEsfera('npcs', 'cenas')).toBe('cenas'));
    it('com nada aberto abre', () => expect(proximaEsfera('', 'cenas')).toBe('cenas'));
});

describe('estaNaCena', () => {
    it('formato novo posicoes[cenaId]', () => expect(estaNaCena({ posicoes: { a: { x: 0 } } }, 'a')).toBe(true));
    it('formato novo em outra cena', () => expect(estaNaCena({ posicoes: { a: { x: 0 } } }, 'b')).toBe(false));
    it('formato antigo posicao.cenaId', () => {
        expect(estaNaCena({ posicao: { cenaId: 'a' } }, 'a')).toBe(true);
        expect(estaNaCena({ posicao: { cenaId: 'a' } }, 'b')).toBe(false);
    });
    it('posicao sem cenaId cai em default', () => {
        expect(estaNaCena({ posicao: { x: 1 } }, 'default')).toBe(true);
        expect(estaNaCena({ posicao: { x: 1 } }, 'a')).toBe(false);
    });
    it('ficha nula, vazia ou sem posicao', () => {
        expect(estaNaCena(null, 'a')).toBe(false);
        expect(estaNaCena(undefined, 'a')).toBe(false);
        expect(estaNaCena({}, 'a')).toBe(false);
    });
});

describe('entidadesDaCena', () => {
    const jogadores = {
        Zeca: { posicoes: { a: {} } },
        'Álvaro': { posicao: { cenaId: 'a' } },
        Bia: { posicoes: { a: {} } },
        Fora: { posicoes: { b: {} } },
        Legado: { posicao: {} },
    };
    it('filtra pela cena e ordena em pt-BR', () => {
        expect(entidadesDaCena(jogadores, 'a', []).map(e => e.nome)).toEqual(['Álvaro', 'Bia', 'Zeca']);
    });
    it('cena default pega posicao sem cenaId', () => {
        expect(entidadesDaCena(jogadores, 'default').map(e => e.nome)).toEqual(['Legado']);
    });
    it('marca ocultos', () => {
        const r = entidadesDaCena(jogadores, 'a', ['Bia']);
        expect(r.find(e => e.nome === 'Bia').oculto).toBe(true);
        expect(r.find(e => e.nome === 'Zeca').oculto).toBe(false);
    });
    it('tokensOcultos nao-array e ignorado', () => {
        expect(entidadesDaCena(jogadores, 'a', { Bia: true }).every(e => !e.oculto)).toBe(true);
        expect(entidadesDaCena(jogadores, 'a', null).every(e => !e.oculto)).toBe(true);
        expect(entidadesDaCena(jogadores, 'a', 'Bia').every(e => !e.oculto)).toBe(true);
    });
    it('jogadores nulo ou vazio da lista vazia', () => {
        expect(entidadesDaCena(null, 'a')).toEqual([]);
        expect(entidadesDaCena({}, 'a')).toEqual([]);
    });
});

describe('alternarTokenOculto', () => {
    it('adiciona', () => expect(alternarTokenOculto(['A'], 'B')).toEqual(['A', 'B']));
    it('remove', () => expect(alternarTokenOculto(['A', 'B'], 'A')).toEqual(['B']));
    it('nao duplica: alternar duas vezes volta ao inicio', () => {
        const um = alternarTokenOculto(['A'], 'B');
        expect(alternarTokenOculto(um, 'B')).toEqual(['A']);
    });
    it('remove todas as ocorrencias de uma lista com repetido', () => {
        expect(alternarTokenOculto(['A', 'A', 'B'], 'A')).toEqual(['B']);
    });
    it('lista vazia vira null', () => expect(alternarTokenOculto(['A'], 'A')).toBeNull());
    it('entrada nao-array comeca do zero', () => {
        expect(alternarTokenOculto(undefined, 'A')).toEqual(['A']);
        expect(alternarTokenOculto(null, 'A')).toEqual(['A']);
        expect(alternarTokenOculto({ A: 1 }, 'A')).toEqual(['A']);
        expect(alternarTokenOculto('A', 'A')).toEqual(['A']);
    });
    it('descarta entradas falsas', () => expect(alternarTokenOculto(['', null, 'A'], 'B')).toEqual(['A', 'B']));
    it('nao muta a entrada', () => {
        const l = ['A']; alternarTokenOculto(l, 'B'); expect(l).toEqual(['A']);
    });
});
