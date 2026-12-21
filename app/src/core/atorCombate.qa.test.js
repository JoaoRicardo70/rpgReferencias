import { describe, it, expect } from 'vitest';
import { valorDoAtor, atorDeValor, listarAtoresDaCena, resolverAtorCombate } from './atorCombate';

const npc = (x = 1, y = 1, cenaId = 'c1') => ({ isNPC: true, posicao: { x, y, cenaId } });
const jogador = () => ({ posicao: { x: 1, y: 1, cenaId: 'c1' } });

describe('valorDoAtor / atorDeValor', () => {
    it('serializa e desserializa ida e volta', () => {
        expect(valorDoAtor({ nome: 'Chefe' })).toBe('n:Chefe');
        expect(atorDeValor('n:Chefe')).toEqual({ nome: 'Chefe' });
        expect(atorDeValor(valorDoAtor({ nome: 'Vilao: 2' }))).toEqual({ nome: 'Vilao: 2' });
    });
    it('vazio/nulo viram "" e null', () => {
        expect(valorDoAtor(null)).toBe('');
        expect(valorDoAtor(undefined)).toBe('');
        expect(atorDeValor('')).toBeNull();
        expect(atorDeValor(null)).toBeNull();
        expect(atorDeValor(undefined)).toBeNull();
    });
    it('prefixo desconhecido e null; "n:" vazio gera nome vazio', () => {
        expect(atorDeValor('j:Heroi')).toBeNull();
        expect(atorDeValor('Heroi')).toBeNull();
        expect(atorDeValor('n:')).toEqual({ nome: '' });
    });
    it('ator sem nome vira valor vazio (nao "n:undefined")', () => {
        expect(valorDoAtor({})).toBe('');
        expect(valorDoAtor({ nome: '' })).toBe('');
    });
    it('atorDeValor lanca se receber nao-string truthy (contrato exige string)', () => {
        expect(() => atorDeValor(123)).toThrow();
    });
});

describe('listarAtoresDaCena', () => {
    it('lista so NPCs posicionados na cena, com rotulo e ordenados naturalmente', () => {
        const personagens = { 'Vilao 10': npc(), 'Vilao 2': npc(), Aliado: jogador(), Chefe: npc() };
        const r = listarAtoresDaCena({ personagens, cenaId: 'c1' });
        expect(r.map(a => a.nome)).toEqual(['Chefe', 'Vilao 2', 'Vilao 10']);
        expect(r[0]).toEqual({ valor: 'n:Chefe', rotulo: '👹 Chefe', nome: 'Chefe' });
    });
    it('reconhece NPC por bio.mesa === "npc"', () => {
        const r = listarAtoresDaCena({ personagens: { Chefe: { bio: { mesa: 'npc' }, posicao: { x: 0, y: 0, cenaId: 'c1' } } }, cenaId: 'c1' });
        expect(r).toHaveLength(1);
    });
    it('NPC de outra cena ou sem posicao fica de fora', () => {
        const personagens = { A: npc(1, 1, 'c2'), B: { isNPC: true }, C: npc(0, 0, 'c1') };
        expect(listarAtoresDaCena({ personagens, cenaId: 'c1' }).map(a => a.nome)).toEqual(['C']);
    });
    it('usa posicoes[cena] quando existe', () => {
        const personagens = { A: { isNPC: true, posicoes: { c9: { x: 1, y: 1 } } } };
        expect(listarAtoresDaCena({ personagens, cenaId: 'c9' })).toHaveLength(1);
    });
    it('sem cenaId so enxerga posicoes na cena "default"', () => {
        const personagens = { A: { isNPC: true, posicao: { x: 1, y: 1 } }, B: npc() };
        expect(listarAtoresDaCena({ personagens }).map(a => a.nome)).toEqual(['A']);
    });
    it('personagens ausente/vazio devolve lista vazia; entradas nulas nao quebram', () => {
        expect(listarAtoresDaCena({})).toEqual([]);
        expect(listarAtoresDaCena({ personagens: {} })).toEqual([]);
        expect(listarAtoresDaCena({ personagens: { A: null, B: undefined } })).toEqual([]);
    });
    it('lanca sem argumento (contrato exige objeto)', () => {
        expect(() => listarAtoresDaCena()).toThrow();
    });
});

describe('resolverAtorCombate', () => {
    const personagens = { Chefe: npc(2, 3, 'c1') };
    it('Mestre com ator valido recebe ficha, posicao e nomes', () => {
        const r = resolverAtorCombate({ nome: 'Chefe' }, { personagens, isMestre: true, cenaId: 'c1' });
        expect(r.nomeFicha).toBe('Chefe');
        expect(r.nomeExibido).toBe('Chefe');
        expect(r.ficha).toBe(personagens.Chefe);
        expect(r.posicao).toEqual({ x: 2, y: 3, cenaId: 'c1', z: 0 });
    });
    it('jogador (nao Mestre) nunca atua como NPC', () => {
        expect(resolverAtorCombate({ nome: 'Chefe' }, { personagens, isMestre: false })).toBeNull();
        expect(resolverAtorCombate({ nome: 'Chefe' }, { personagens })).toBeNull();
    });
    it('ator nulo, sem nome ou ficha inexistente devolve null', () => {
        expect(resolverAtorCombate(null, { personagens, isMestre: true })).toBeNull();
        expect(resolverAtorCombate({}, { personagens, isMestre: true })).toBeNull();
        expect(resolverAtorCombate({ nome: '' }, { personagens, isMestre: true })).toBeNull();
        expect(resolverAtorCombate({ nome: 'Fantasma' }, { personagens, isMestre: true })).toBeNull();
        expect(resolverAtorCombate({ nome: 'Chefe' }, { isMestre: true })).toBeNull();
    });
    it('sem segundo argumento nao lanca', () => {
        expect(resolverAtorCombate({ nome: 'Chefe' })).toBeNull();
    });
    it('ficha sem posicao resolve com posicao null', () => {
        const r = resolverAtorCombate({ nome: 'Chefe' }, { personagens: { Chefe: { isNPC: true } }, isMestre: true });
        expect(r.posicao).toBeNull();
    });
    it('resolve tambem uma ficha que nao e NPC (nao filtra por tipo)', () => {
        const r = resolverAtorCombate({ nome: 'Aliado' }, { personagens: { Aliado: jogador() }, isMestre: true });
        expect(r).not.toBeNull();
    });
});
