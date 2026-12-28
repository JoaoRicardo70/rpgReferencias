import { describe, it, expect } from 'vitest';
import {
    lerSelosHierarquia, valorDoSelo, grauParaReligar, grauDaSingularidade, capitulosDaParte, partesVisiveisClassificacao,
    capituloTemDados, parteSeladaParaJogador, PARTES_CLASSIFICACAO, GRAU_PADRAO_SINGULARIDADE,
} from './partesClassificacao.js';

const ficha = (h = {}, combate) => ({ hierarquia: h, ...(combate ? { combate } : {}) });

describe('lerSelosHierarquia', () => {
    it('só true conta para poder/infinity/ocular; Singularidade precisa de Grau válido', () => {
        expect(lerSelosHierarquia(ficha({ poder: true, infinity: 'true', ocular: 1, singularidade: '0' }))).toEqual({ poder: true, infinity: false, singularidade: true, ocular: false });
        expect(lerSelosHierarquia(ficha({ singularidade: '3' })).singularidade).toBe(true);
        expect(lerSelosHierarquia(ficha({ singularidade: 0 })).singularidade).toBe(true);
        expect(lerSelosHierarquia(ficha({ singularidade: '' })).singularidade).toBe(false);
        expect(lerSelosHierarquia(ficha({ singularidade: '7' })).singularidade).toBe(false);
        expect(lerSelosHierarquia(ficha({ singularidade: true })).singularidade).toBe(false);
    });
    it('ficha sem hierarquia', () => {
        expect(lerSelosHierarquia(undefined)).toEqual({ poder: false, infinity: false, singularidade: false, ocular: false });
    });
    it('grauDaSingularidade', () => {
        expect(grauDaSingularidade(ficha({ singularidade: '2' }))).toBe('2');
        expect(grauDaSingularidade(ficha({ singularidade: 'x' }))).toBe('');
        expect(grauDaSingularidade(null)).toBe('');
    });
});

describe('valorDoSelo e grauParaReligar', () => {
    it('Singularidade: Grau ao liberar, "" ao selar; Grau inválido vira o padrão', () => {
        expect(valorDoSelo('singularidade', true, '0')).toBe('0');
        expect(valorDoSelo('singularidade', true, 1)).toBe('1');
        expect(valorDoSelo('singularidade', true, '9')).toBe(GRAU_PADRAO_SINGULARIDADE);
        expect(valorDoSelo('singularidade', true)).toBe('3');
        expect(valorDoSelo('singularidade', false, '0')).toBe('');
    });
    it('os outros viram booleano', () => {
        expect(valorDoSelo('poder', 1)).toBe(true);
        expect(valorDoSelo('infinity', 0)).toBe(false);
        expect(valorDoSelo('ocular', 'x')).toBe(true);
    });
    it('religar usa o Grau anterior se válido, senão o padrão', () => {
        expect(grauParaReligar(ficha({ singularidadeGrauAnterior: '0' }))).toBe('0');
        expect(grauParaReligar(ficha({ singularidadeGrauAnterior: 2 }))).toBe('2');
        expect(grauParaReligar(ficha({ singularidadeGrauAnterior: 'x' }))).toBe('3');
        expect(grauParaReligar(undefined)).toBe('3');
    });
});

describe('capitulosDaParte', () => {
    it('Poder/Infinity: o próprio capítulo + o da Vertente', () => {
        const f = ficha({ poder: true, poderVertente: 'Acumulativo', infinity: true, infinityVertente: 'Conceitual' });
        // Acumulativo leva Marcadores & Adaptação para dentro da parte.
        expect(capitulosDaParte('poder', f)).toEqual(['poder', 'acumulativo']);
        expect(capitulosDaParte('infinity', f)).toEqual(['infinity', 'conceitual']);
        expect(capitulosDaParte('poder', ficha({ poderVertente: 'Inexistente' }))).toEqual(['poder']);
        expect(capitulosDaParte('poder', ficha({ poderVertente: 'Elemental' }))).toEqual(['poder', 'elemental']);
        expect(capitulosDaParte('infinity', ficha({ infinityVertente: 'Utilitario' }))).toEqual(['infinity', 'utilitario']);
    });
    it('Singularidade ganha "arquivo" só no Grau 0', () => {
        expect(capitulosDaParte('singularidade', ficha({ singularidade: '0' }))).toEqual(['singularidade', 'arquivo']);
        expect(capitulosDaParte('singularidade', ficha({ singularidade: '1' }))).toEqual(['singularidade']);
        expect(capitulosDaParte('singularidade', ficha({}), true)).toEqual(['singularidade']);
    });
    it('Comum (jogador): Vertentes usadas por partes liberadas saem; soltas só com dados', () => {
        const f = ficha({ poder: true, poderVertente: 'Conceitual' }, { leis: [{ n: 1 }], copias: [{ n: 1 }] });
        expect(capitulosDaParte('comum', f)).toEqual(['utilitario']);
        // Sem Acumulativo e sem nada em uso, o jogador não vê Marcadores & Adaptação.
        expect(capitulosDaParte('comum', ficha({}))).toEqual([]);
    });
    it('Comum (jogador): Vertente de parte SELADA com dados vai para o Comum', () => {
        const f = ficha({ poder: false, poderVertente: 'Conceitual' }, { leis: [{ n: 1 }] });
        expect(capitulosDaParte('comum', f)).toEqual(['conceitual']);
        // Acumulativo de parte selada, sem nada em uso: não aparece; com Stacks, vai para o Comum.
        expect(capitulosDaParte('comum', ficha({ poder: false, poderVertente: 'Acumulativo' }))).toEqual([]);
        expect(capitulosDaParte('comum', { ...ficha({ poder: false, poderVertente: 'Acumulativo' }), marcadores: [{ nome: 'x' }] })).toEqual(['acumulativo']);
    });
    it('Comum (Mestre): só os capítulos que correspondem à ficha, como para o jogador', () => {
        expect(capitulosDaParte('comum', ficha({}), true)).toEqual([]);
        // Mestre: Vertente da parte (mesmo selada) fica na parte; Leis em uso vão para o Comum
        expect(capitulosDaParte('comum', ficha({ poder: false, poderVertente: 'Acumulativo', infinityVertente: 'Elemental' }, { leis: [{ n: 1 }] }), true)).toEqual(['conceitual']);
    });
    it('capituloTemDados', () => {
        expect(capituloTemDados(ficha({}, { leis: [1] }), 'conceitual')).toBe(true);
        expect(capituloTemDados(ficha({}, { leis: [] }), 'conceitual')).toBe(false);
        expect(capituloTemDados(ficha({}, { copias: {} }), 'utilitario')).toBe(false);
        expect(capituloTemDados(ficha({}, { leis: [1] }), 'elemental')).toBe(false);
        expect(capituloTemDados(undefined, 'conceitual')).toBe(false);
    });
});

describe('partesVisiveisClassificacao', () => {
    it('jogador só vê as liberadas + Comum', () => {
        // Comum sem capítulo some (jogador sem nada liberado fica sem partes).
        expect(partesVisiveisClassificacao(ficha({}), false).map(p => p.id)).toEqual([]);
        // Grau 0 manipula a Realidade: o Comum fica só com esse capítulo e leva o nome dele.
        const comGrau0 = partesVisiveisClassificacao(ficha({ infinity: true, singularidade: '0' }), false);
        expect(comGrau0.map(p => p.id)).toEqual(['infinity', 'singularidade', 'comum']);
        expect(comGrau0.find(p => p.id === 'comum')).toMatchObject({ capitulos: ['realidade'], label: 'Manipulação de Realidade' });
        expect(partesVisiveisClassificacao(ficha({ infinity: true, singularidade: '1' }), false).map(p => p.id)).toEqual(['infinity', 'singularidade']);
        expect(partesVisiveisClassificacao({ ...ficha({}), marcadores: [{ nome: 'x' }] }, false).map(p => p.id)).toEqual(['comum']);
    });
    it('os três acumulam', () => {
        const ps = partesVisiveisClassificacao(ficha({ poder: true, infinity: true, singularidade: '0', poderVertente: 'Acumulativo' }), false);
        expect(ps.map(p => p.id)).toEqual(['poder', 'infinity', 'singularidade', 'comum']);
        expect(ps.find(p => p.id === 'poder').capitulos).toEqual(['poder', 'acumulativo']);
        expect(ps.find(p => p.id === 'singularidade').capitulos).toEqual(['singularidade', 'arquivo']);
    });
    it('Mestre vê todas, mesmo seladas (o Comum só com capítulo)', () => {
        expect(partesVisiveisClassificacao(ficha({}), true).map(p => p.id)).toEqual(['poder', 'infinity', 'singularidade']);
        expect(partesVisiveisClassificacao(ficha({}, { leis: [{ n: 1 }] }), true).map(p => p.id)).toEqual(PARTES_CLASSIFICACAO.map(p => p.id));
    });
    it('parteSeladaParaJogador: Comum nunca é selada', () => {
        const comum = PARTES_CLASSIFICACAO.find(p => p.id === 'comum');
        const poder = PARTES_CLASSIFICACAO.find(p => p.id === 'poder');
        expect(parteSeladaParaJogador(comum, ficha({}))).toBe(false);
        expect(parteSeladaParaJogador(poder, ficha({}))).toBe(true);
        expect(parteSeladaParaJogador(poder, ficha({ poder: true }))).toBe(false);
    });
});
