import { describe, it, expect, beforeEach } from 'vitest';
import useStore from './useStore';
import { getNivelDominio, nomeDoDominio } from '../core/dominios';

// QA — carregarDadosFicha conserta Domínios aninhados/inseguros.

const PROIBIDOS = /[/.#$[\]]/;
const carregar = (dominios) => {
    useStore.getState().carregarDadosFicha({ dominios });
    return useStore.getState().minhaFicha.dominios;
};
const reais = (d) => Object.entries(d).filter(([, v]) => v && 'nivel' in v);

describe('carregarDadosFicha e Domínios', () => {
    beforeEach(() => { useStore.getState().carregarDadosFicha({ dominios: {} }); });

    it('aninhado vira uma chave plana e segura, mantendo o nível', () => {
        const d = carregar({ 'Truques Arcanos': { Negros: { nivel: 2, categoria: 'mana' } } });
        expect(d['Truques Arcanos']).toBeUndefined();
        expect(reais(d).map(([k, v]) => [nomeDoDominio(k), v.nivel])).toEqual([['Truques Arcanos/Negros', 2]]);
        reais(d).forEach(([k]) => expect(k).not.toMatch(PROIBIDOS));
        expect(getNivelDominio(useStore.getState().minhaFicha, 'Truques Arcanos/Negros')).toBe(2);
    });

    it('chave plana antiga com "/" é migrada; comuns e gavetas ficam', () => {
        const d = carregar({ 'A/B': { nivel: 3 }, Fogo: { nivel: 1 }, elementos: { Gelo: { nivel: 1 } } });
        reais(d).forEach(([k]) => expect(k).not.toMatch(PROIBIDOS));
        expect(reais(d).map(([k]) => nomeDoDominio(k)).sort()).toEqual(['A/B', 'Fogo']);
        expect(d.elementos).toEqual({ Gelo: { nivel: 1 } });
    });

    it('carregar o resultado de novo não muda nada', () => {
        const d1 = structuredClone(carregar({ 'Truques Arcanos': { Negros: { nivel: 2 } } }));
        expect(carregar(d1)).toEqual(d1);
    });
});
