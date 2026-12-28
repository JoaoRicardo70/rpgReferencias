import { describe, it, expect } from 'vitest';
import { capitulosDaParte, capituloTemDados, partesVisiveisClassificacao } from './partesClassificacao.js';

// QA — página IV: os capítulos que sobram (Comum) só aparecem para quem corresponde, Mestre incluído.

const ficha = (h = {}, extra = {}) => ({ hierarquia: h, ...extra });
const item = (vertente, categoria, outros = {}) => ({ nome: `Item ${vertente}`, vertente, ...(categoria === undefined ? {} : { categoria }), ...outros });
const comum = (f, mestre = false) => capitulosDaParte('comum', f, mestre);

describe('capituloTemDados — itens do Grimório do mesmo tipo', () => {
    it('Poder, Infinity e Singularidade com a Vertente contam', () => {
        expect(capituloTemDados(ficha({}, { poderes: [item('Conceitual', 'poder')] }), 'conceitual')).toBe(true);
        expect(capituloTemDados(ficha({}, { poderes: [item('Conceitual', 'infinity')] }), 'conceitual')).toBe(true);
        expect(capituloTemDados(ficha({}, { poderes: [item('Elemental', 'singularidade')] }), 'elemental')).toBe(true);
        expect(capituloTemDados(ficha({}, { poderes: [item('Utilitario', 'poder')] }), 'utilitario')).toBe(true);
    });
    it('sem categoria (ou categoria vazia) conta como Poder', () => {
        expect(capituloTemDados(ficha({}, { poderes: [item('Elemental')] }), 'elemental')).toBe(true);
        expect(capituloTemDados(ficha({}, { poderes: [item('Elemental', '')] }), 'elemental')).toBe(true);
        expect(capituloTemDados(ficha({}, { poderes: [item('Elemental', null)] }), 'elemental')).toBe(true);
    });
    it('apelidos de categoria e Vertente com acento/maiúsculas são aceitos', () => {
        expect(capituloTemDados(ficha({}, { poderes: [item('Utilitário', 'Infinities')] }), 'utilitario')).toBe(true);
        expect(capituloTemDados(ficha({}, { poderes: [item('CONCEITUAL', 'Singularidades')] }), 'conceitual')).toBe(true);
        expect(capituloTemDados(ficha({}, { poderes: [item('elemental', 'Poderes')] }), 'elemental')).toBe(true);
    });
    it('outras categorias (Habilidade, Forma, Ocular, Expansão, Raça, desconhecida) não contam', () => {
        for (const cat of ['habilidade', 'forma', 'ocular', 'expansao', 'habilidadeRaca', 'qualquerCoisa']) {
            expect(capituloTemDados(ficha({}, { poderes: [item('Elemental', cat)] }), 'elemental')).toBe(false);
            expect(capituloTemDados(ficha({}, { poderes: [item('Conceitual', cat)] }), 'conceitual')).toBe(false);
        }
    });
    it('Vertente de outro capítulo, inválida ou ausente não conta', () => {
        expect(capituloTemDados(ficha({}, { poderes: [item('Conceitual', 'poder')] }), 'elemental')).toBe(false);
        expect(capituloTemDados(ficha({}, { poderes: [item('Fogo', 'poder')] }), 'elemental')).toBe(false);
        expect(capituloTemDados(ficha({}, { poderes: [{ nome: 'x', categoria: 'poder' }] }), 'elemental')).toBe(false);
    });
    it('lista suja ou não-array não quebra', () => {
        expect(capituloTemDados(ficha({}, { poderes: [null, undefined, 3, 'x', item('Elemental', 'poder')] }), 'elemental')).toBe(true);
        expect(capituloTemDados(ficha({}, { poderes: [null, 'x'] }), 'elemental')).toBe(false);
        expect(capituloTemDados(ficha({}, { poderes: 'Elemental' }), 'elemental')).toBe(false);
        expect(capituloTemDados(ficha({}, { poderes: null }), 'conceitual')).toBe(false);
        expect(capituloTemDados(null, 'elemental')).toBe(false);
        expect(capituloTemDados(ficha({}), 'realidade')).toBe(false);
        expect(capituloTemDados(ficha({}), 'inexistente')).toBe(false);
    });
    it('Elemental não conta Leis nem Cópias; ataquesElementais sozinhos não abrem o Reator', () => {
        expect(capituloTemDados(ficha({}, { combate: { leis: [1], copias: [1] } }), 'elemental')).toBe(false);
        expect(capituloTemDados(ficha({}, { ataquesElementais: [{ nome: 'Bola de Fogo', vertente: 'Elemental' }] }), 'elemental')).toBe(false);
    });
});

describe('capituloTemDados — Utilitário e o "Aprendido de outros"', () => {
    it('poder ensinado por outro abre a Matriz (mesmo de categoria Habilidade)', () => {
        expect(capituloTemDados(ficha({}, { poderes: [{ nome: 'Rasengan', categoria: 'habilidade', ensinadoPor: 'Jiraiya' }] }), 'utilitario')).toBe(true);
    });
    it('despertar da Singularidade em ataquesElementais abre a Matriz', () => {
        expect(capituloTemDados(ficha({}, { ataquesElementais: [{ nome: 'Chama Negra', despertarSingularidade: { de: 'Arquivo' } }] }), 'utilitario')).toBe(true);
    });
    it('aceita poderes guardados como objeto (formato do Firebase)', () => {
        expect(capituloTemDados(ficha({}, { poderes: { a: { nome: 'X', ensinadoPor: 'Mestre' } } }), 'utilitario')).toBe(true);
    });
    it('ensinadoPor vazio, despertar não-objeto ou sem nome não contam', () => {
        expect(capituloTemDados(ficha({}, { poderes: [{ nome: 'X', ensinadoPor: '   ' }] }), 'utilitario')).toBe(false);
        expect(capituloTemDados(ficha({}, { poderes: [{ nome: 'X', despertarSingularidade: true }] }), 'utilitario')).toBe(false);
        expect(capituloTemDados(ficha({}, { poderes: [{ nome: '', ensinadoPor: 'Ana' }] }), 'utilitario')).toBe(false);
    });
    it('aprendido de outros não abre os outros capítulos', () => {
        const f = ficha({}, { poderes: [{ nome: 'X', ensinadoPor: 'Ana' }] });
        expect(capituloTemDados(f, 'conceitual')).toBe(false);
        expect(capituloTemDados(f, 'elemental')).toBe(false);
    });
});

describe('capitulosDaParte("comum") — só o que corresponde', () => {
    it('ficha vazia: nada, para jogador e Mestre', () => {
        expect(comum(ficha({}))).toEqual([]);
        expect(comum(ficha({}), true)).toEqual([]);
        expect(comum(undefined)).toEqual([]);
        expect(comum(undefined, true)).toEqual([]);
    });
    it('Mestre não vê Reator/Distorção/Matriz sem dados (nem com a Vertente marcada em parte nenhuma)', () => {
        expect(comum(ficha({ poder: true, infinity: true, singularidade: '1' }), true)).toEqual([]);
    });
    it('item do Grimório leva o capítulo dele para o Comum, na ordem fixa', () => {
        const f = ficha({}, { poderes: [item('Utilitario', 'poder'), item('Elemental', 'infinity'), item('Conceitual', 'singularidade')] });
        expect(comum(f)).toEqual(['elemental', 'conceitual', 'utilitario']);
        expect(comum(f, true)).toEqual(['elemental', 'conceitual', 'utilitario']);
    });
    it('jogador: Vertente de parte LIBERADA fica na parte, não no Comum', () => {
        const f = ficha({ poder: true, poderVertente: 'Elemental' }, { poderes: [item('Elemental', 'poder')] });
        expect(comum(f)).toEqual([]);
        expect(capitulosDaParte('poder', f)).toEqual(['poder', 'elemental']);
    });
    it('jogador: Vertente de parte SELADA com item vai para o Comum; Mestre a vê na parte', () => {
        const f = ficha({ infinity: false, infinityVertente: 'Utilitário' }, { poderes: [item('Utilitario', 'infinity')] });
        expect(comum(f)).toEqual(['utilitario']);
        expect(comum(f, true)).toEqual([]);
    });
    it('Singularidade liberada (Grau) também é dona do capítulo da Vertente dela', () => {
        const f = ficha({ singularidade: '2', singularidadeVertente: 'Conceitual' }, { combate: { leis: [{ n: 1 }] } });
        expect(comum(f)).toEqual([]);
        expect(capitulosDaParte('singularidade', f)).toEqual(['singularidade', 'conceitual']);
        // Selada (sem Grau): para o jogador o capítulo volta ao Comum.
        expect(comum(ficha({ singularidade: '', singularidadeVertente: 'Conceitual' }, { combate: { leis: [{ n: 1 }] } }))).toEqual(['conceitual']);
    });
    it('Vertente marcada numa parte não puxa o capítulo de outra Vertente', () => {
        const f = ficha({ poder: true, poderVertente: 'Elemental' }, { poderes: [item('Conceitual', 'poder')] });
        expect(comum(f)).toEqual(['conceitual']);
        expect(comum(f, true)).toEqual(['conceitual']);
    });
    it('Mestre: ensinado por outro aparece como Matriz no Comum', () => {
        expect(comum(ficha({}, { poderes: [{ nome: 'X', ensinadoPor: 'Ana' }] }), true)).toEqual(['utilitario']);
    });
});

describe('capitulosDaParte("comum") — Manipulação de Realidade', () => {
    it('Mestre não ganha mais a Realidade de graça', () => {
        expect(comum(ficha({}), true)).not.toContain('realidade');
        expect(comum(ficha({ poder: true, infinity: true, singularidade: '3' }), true)).not.toContain('realidade');
    });
    it('Técnica > 0 ou Autoridade acima de Comum abrem, para jogador e Mestre, depois dos outros capítulos', () => {
        expect(comum(ficha({ realidadeTecnica: 1 }))).toEqual(['realidade']);
        expect(comum(ficha({ realidadeTecnica: '3' }), true)).toEqual(['realidade']);
        expect(comum(ficha({ realidadeAutoridade: 'filho' }))).toEqual(['realidade']);
        expect(comum(ficha({ realidadeAutoridade: 'divindade' }, { combate: { leis: [1] } }), true)).toEqual(['conceitual', 'realidade']);
    });
    it('Grau 0 tem a Autoridade automática; marcada como Comum, perde', () => {
        expect(comum(ficha({ singularidade: '0' }))).toEqual(['realidade']);
        expect(comum(ficha({ singularidade: '0' }), true)).toEqual(['realidade']);
        expect(comum(ficha({ singularidade: '0', realidadeAutoridade: 'comum' }), true)).toEqual([]);
        expect(comum(ficha({ singularidade: '0', realidadeAutoridade: 'comum', realidadeTecnica: 2 }))).toEqual(['realidade']);
    });
    it('Técnica 0, negativa, inválida ou Autoridade desconhecida não abrem', () => {
        expect(comum(ficha({ realidadeTecnica: 0 }), true)).toEqual([]);
        expect(comum(ficha({ realidadeTecnica: -2 }), true)).toEqual([]);
        expect(comum(ficha({ realidadeTecnica: 'abc' }), true)).toEqual([]);
        expect(comum(ficha({ realidadeTecnica: 0.5 }), true)).toEqual([]);
        expect(comum(ficha({ realidadeAutoridade: 'toString' }), true)).toEqual([]);
        expect(comum(ficha({ realidadeAutoridade: '' }), true)).toEqual([]);
    });
});

describe('partesVisiveisClassificacao — Comum vazio some, cheio leva o nome', () => {
    it('Mestre com ficha sem nada: só as três partes (seladas), sem Comum', () => {
        expect(partesVisiveisClassificacao(ficha({}), true).map(p => p.id)).toEqual(['poder', 'infinity', 'singularidade']);
    });
    it('Comum com um capítulo só leva nome e ícone dele', () => {
        const reator = partesVisiveisClassificacao(ficha({}, { poderes: [item('Elemental', 'poder')] }), false);
        expect(reator).toHaveLength(1);
        expect(reator[0]).toMatchObject({ id: 'comum', capitulos: ['elemental'], label: 'Reator de Ressonância', icon: '🌪️' });
        const matriz = partesVisiveisClassificacao(ficha({}, { poderes: [{ nome: 'X', ensinadoPor: 'Ana' }] }), true).find(p => p.id === 'comum');
        expect(matriz).toMatchObject({ capitulos: ['utilitario'], label: 'Matriz Utilitária', icon: '🛠️' });
        const distorcao = partesVisiveisClassificacao(ficha({}, { poderes: [item('Conceitual', 'infinity')] }), true).find(p => p.id === 'comum');
        expect(distorcao).toMatchObject({ label: 'Distorção Conceitual', icon: '🧩' });
    });
    it('Comum com vários capítulos (sem Acumulativo) vira "Outros capítulos" com o ícone do primeiro', () => {
        const c = partesVisiveisClassificacao(ficha({ realidadeTecnica: 1 }, { poderes: [item('Conceitual', 'poder')] }), false).find(p => p.id === 'comum');
        expect(c).toMatchObject({ capitulos: ['conceitual', 'realidade'], label: 'Outros capítulos', icon: '🧩' });
    });
    it('com o Acumulativo primeiro, mantém "Marcadores & Adaptação"', () => {
        const c = partesVisiveisClassificacao({ ...ficha({}, { poderes: [item('Elemental', 'poder')] }), marcadores: [{ nome: 'x' }] }, true).find(p => p.id === 'comum');
        expect(c).toMatchObject({ capitulos: ['acumulativo', 'elemental'], label: 'Marcadores & Adaptação', icon: '⚖️' });
    });
    it('não muta a constante das partes entre chamadas (rótulo do Comum volta ao original)', () => {
        partesVisiveisClassificacao(ficha({}, { poderes: [item('Elemental', 'poder')] }), false);
        const c = partesVisiveisClassificacao({ ...ficha({}), marcadores: [{ nome: 'x' }] }, false).find(p => p.id === 'comum');
        expect(c.label).toBe('Marcadores & Adaptação');
    });
    it('jogador: parte liberada com a Vertente e Comum vazio não ganha Comum', () => {
        const ps = partesVisiveisClassificacao(ficha({ poder: true, poderVertente: 'Elemental' }, { poderes: [item('Elemental', 'poder')] }), false);
        expect(ps.map(p => p.id)).toEqual(['poder']);
    });
});
