import { describe, it, expect } from 'vitest';
import {
    CAPITULO_DA_VERTENTE, CAPITULOS_DE_VERTENTE, capitulosDaParte, capituloTemDados, partesVisiveisClassificacao, LABEL_CAPITULO_CLASSIFICACAO,
} from './partesClassificacao';

// QA - capítulo Marcadores & Adaptação ('acumulativo') como capítulo da Vertente Acumulativo (core/partesClassificacao.js).

const ficha = (hierarquia = {}, combate = {}, extra = {}) => ({ hierarquia, combate, poderes: [], ...extra });
const ids = (ps) => ps.map(p => p.id);
const comum = (ps) => ps.find(p => p.id === 'comum');

describe('mapa de Vertentes', () => {
    it('Acumulativo tem capítulo próprio e vem primeiro', () => {
        expect(CAPITULO_DA_VERTENTE.Acumulativo).toBe('acumulativo');
        expect(CAPITULOS_DE_VERTENTE[0]).toBe('acumulativo');
        expect(LABEL_CAPITULO_CLASSIFICACAO.acumulativo.label).toBe('Marcadores & Adaptação');
    });
});

describe('dentro da parte liberada com Vertente Acumulativo', () => {
    it('Poder / Infinity / Singularidade', () => {
        expect(capitulosDaParte('poder', ficha({ poder: true, poderVertente: 'Acumulativo' }))).toEqual(['poder', 'acumulativo']);
        expect(capitulosDaParte('infinity', ficha({ infinity: true, infinityVertente: 'Acumulativo' }))).toEqual(['infinity', 'acumulativo']);
        expect(capitulosDaParte('singularidade', ficha({ singularidade: '2', singularidadeVertente: 'Acumulativo' }))).toEqual(['singularidade', 'acumulativo']);
        expect(capitulosDaParte('singularidade', ficha({ singularidade: '0', singularidadeVertente: 'Acumulativo' }))).toEqual(['singularidade', 'arquivo', 'acumulativo']);
    });
    it('Vertente escrita em minúsculas/sem acento também vale', () => {
        expect(capitulosDaParte('poder', ficha({ poder: true, poderVertente: 'acumulativo' }))).toEqual(['poder', 'acumulativo']);
    });
    it('na parte liberada, o Comum não repete o capítulo (mesmo com dados)', () => {
        const f = ficha({ poder: true, poderVertente: 'Acumulativo' }, { adaptacaoLigada: true }, { marcadores: [{ nome: 'x' }] });
        expect(capitulosDaParte('comum', f)).not.toContain('acumulativo');
        const ps = partesVisiveisClassificacao(f);
        expect(ids(ps)).toEqual(['poder']);
        expect(ps[0].capitulos).toEqual(['poder', 'acumulativo']);
    });
    it('Infinity selada com Acumulativo + dados: jogador vê no Comum', () => {
        const f = ficha({ infinity: false, infinityVertente: 'Acumulativo' }, { adaptacaoRegras: { acerto: true } });
        const ps = partesVisiveisClassificacao(f);
        expect(ids(ps)).toEqual(['comum']);
        expect(comum(ps)).toMatchObject({ capitulos: ['acumulativo'], label: 'Marcadores & Adaptação' });
    });
    it('Mestre: a parte selada com Acumulativo leva o capítulo e o Comum não', () => {
        const f = ficha({ infinity: false, infinityVertente: 'Acumulativo' });
        expect(capitulosDaParte('infinity', f, true)).toEqual(['infinity', 'acumulativo']);
        expect(capitulosDaParte('comum', f, true)).not.toContain('acumulativo');
    });
});

describe('Comum só com o capítulo em uso', () => {
    const emUso = [
        ['marcadores (lista)', ficha({}, {}, { marcadores: [{ nome: 'x' }] })],
        ['marcadores (objeto do Firebase)', ficha({}, {}, { marcadores: { 0: { nome: 'x' } } })],
        ['adaptacaoLigada', ficha({}, { adaptacaoLigada: true })],
        ['adaptacaoTurnos > 0', ficha({}, { adaptacaoTurnos: 2 })],
        ['adaptacaoTurnos em texto', ficha({}, { adaptacaoTurnos: '3' })],
        ['zenkaiLigado', ficha({}, { zenkaiLigado: true })],
        ['golpes da Adaptação por tipo', ficha({}, { adaptacaoTipos: { golpes: { fogo: 1 } } })],
        ['regras da Adaptação Infinita', ficha({}, { adaptacaoRegras: { queda: true } })],
        ['Poder do Grimório Acumulativo', ficha({}, {}, { poderes: [{ nome: 'P', vertente: 'Acumulativo' }] })],
        ['Infinity do Grimório Acumulativo', ficha({}, {}, { poderes: [{ nome: 'I', categoria: 'infinity', vertente: 'Acumulativo' }] })],
        ['Singularidade do Grimório Acumulativo', ficha({}, {}, { poderes: [{ nome: 'S', categoria: 'singularidade', vertente: 'Acumulativo' }] })],
        ['modelo com adaptacao.ligou', ficha({}, {}, { poderes: [{ nome: 'M', modelo: { adaptacao: { ligou: true } } }] })],
        ['efeito adaptacao_tipo', ficha({}, {}, { poderes: [{ id: 1, nome: 'A', ativa: true, efeitos: [{ atributo: 'adaptacao_tipo', propriedade: 'base', valor: 10 }] }] })],
    ];
    emUso.forEach(([nome, f]) => {
        it(`em uso: ${nome}`, () => {
            expect(capituloTemDados(f, 'acumulativo')).toBe(true);
            expect(capitulosDaParte('comum', f)).toEqual(['acumulativo']);
            const ps = partesVisiveisClassificacao(f);
            expect(comum(ps)).toMatchObject({ label: 'Marcadores & Adaptação', capitulos: ['acumulativo'] });
        });
    });
    const semUso = [
        ['nada', ficha({})],
        ['marcadores vazios', ficha({}, {}, { marcadores: [] })],
        ['marcadores objeto vazio', ficha({}, {}, { marcadores: {} })],
        ['adaptacaoLigada false', ficha({}, { adaptacaoLigada: false })],
        ['adaptacaoLigada "true" (texto)', ficha({}, { adaptacaoLigada: 'true' })],
        ['adaptacaoTurnos 0', ficha({}, { adaptacaoTurnos: 0 })],
        ['adaptacaoTipos sem golpes', ficha({}, { adaptacaoTipos: { marco: 'k', golpes: {} } })],
        ['adaptacaoRegras vazias', ficha({}, { adaptacaoRegras: {} })],
        ['Habilidade Acumulativo (não é da Hierarquia)', ficha({}, {}, { poderes: [{ nome: 'H', categoria: 'habilidade', vertente: 'Acumulativo' }] })],
        ['Poder com outra Vertente', ficha({}, {}, { poderes: [{ nome: 'P', vertente: 'Elemental' }] })],
        ['modelo com adaptacao.ligou false', ficha({}, {}, { poderes: [{ nome: 'M', modelo: { adaptacao: { ligou: false } } }] })],
        ['efeito adaptacao_tipo de Poder desligado', ficha({}, {}, { poderes: [{ id: 1, nome: 'A', ativa: false, efeitos: [{ atributo: 'adaptacao_tipo', propriedade: 'base', valor: 10 }] }] })],
        ['poderes com lixo', ficha({}, {}, { poderes: [null, 'x', 3] })],
    ];
    semUso.forEach(([nome, f]) => {
        it(`sem uso: ${nome}`, () => {
            expect(capituloTemDados(f, 'acumulativo')).toBe(false);
            // Um Poder Elemental do Grimório leva o Reator (é o capítulo dele), mas nunca Marcadores & Adaptação.
            expect(capitulosDaParte('comum', f)).toEqual(nome === 'Poder com outra Vertente' ? ['elemental'] : []);
            if (nome !== 'Poder com outra Vertente') expect(partesVisiveisClassificacao(f)).toEqual([]);
        });
    });
    it('ficha nula/sem combate não quebra', () => {
        expect(capituloTemDados(null, 'acumulativo')).toBe(false);
        expect(capituloTemDados({}, 'acumulativo')).toBe(false);
        expect(() => partesVisiveisClassificacao(null)).not.toThrow();
        expect(partesVisiveisClassificacao(null)).toEqual([]);
    });
});

describe('nome do Comum', () => {
    it('primeiro capítulo acumulativo: Marcadores & Adaptação, mesmo com outros capítulos', () => {
        const f = ficha({}, { adaptacaoLigada: true, leis: [{ n: 1 }] });
        const c = comum(partesVisiveisClassificacao(f));
        expect(c.capitulos).toEqual(['acumulativo', 'conceitual']);
        expect(c.label).toBe('Marcadores & Adaptação');
    });
    it('sem acumulativo e um capítulo: o nome dele; dois: Outros capítulos', () => {
        const um = comum(partesVisiveisClassificacao(ficha({}, { leis: [{ n: 1 }] })));
        expect(um).toMatchObject({ label: 'Distorção Conceitual', icon: LABEL_CAPITULO_CLASSIFICACAO.conceitual.icon });
        const dois = comum(partesVisiveisClassificacao(ficha({}, { leis: [{ n: 1 }], copias: [{ n: 1 }] })));
        expect(dois.label).toBe('Outros capítulos');
    });
    it('Mestre numa ficha sem nada correspondente: sem Comum', () => {
        expect(comum(partesVisiveisClassificacao(ficha({}), true))).toBeUndefined();
    });
    it('Mestre com todas as Vertentes nas partes e Realidade: Comum só com Realidade e leva esse nome', () => {
        const f = ficha({ poderVertente: 'Acumulativo', infinityVertente: 'Elemental', singularidadeVertente: 'Conceitual', realidadeTecnica: 1 }, { copias: [] });
        const c = comum(partesVisiveisClassificacao(f, true));
        expect(c.capitulos).toEqual(['realidade']);
        expect(c.label).toBe('Manipulação de Realidade');
    });
});
