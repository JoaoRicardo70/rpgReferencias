import { describe, it, expect } from 'vitest';
import { produce } from 'immer';
import {
    normalizarOrigemAdaptacao, origemDaAdaptacao, rotuloOrigemAdaptacao, motivoAdaptacaoParada, textoComOrigem,
    opcoesDeOrigem, definirOrigemAdaptacao, LIMITE_NOME_ORIGEM, LIMITE_COMO_ORIGEM,
} from './origemAdaptacao';

const FRASE = 'Adaptação: +5% neste turno';
const item = (extra = {}) => ({ id: 'p1', nome: 'Poder A', categoria: 'poder', ativa: true, ...extra });
const fichaCom = (poderes, origem, combate = {}) => ({ poderes, combate: { ...combate, ...(origem ? { adaptacaoOrigem: origem } : {}) } });
const ref = (extra = {}) => ({ tipo: 'poder', id: 'p1', nome: 'Poder A', ...extra });

describe('normalizarOrigemAdaptacao', () => {
    it.each([null, undefined, 0, 1, '', 'poder', true, [], {}, { tipo: 'outro', nome: 'x' }, { nome: 'x' }, { tipo: 'poder' }, { tipo: 'poder', id: '  ', nome: ' ' }, { tipo: 'livre' }, { tipo: 'livre', nome: '   ', como: '  ' }])('lixo %j vira null', (v) => {
        expect(normalizarOrigemAdaptacao(v)).toBeNull();
    });
    it('corta nome em 60 e como em 300, aparando espaços', () => {
        expect(LIMITE_NOME_ORIGEM).toBe(60); expect(LIMITE_COMO_ORIGEM).toBe(300);
        const r = normalizarOrigemAdaptacao({ tipo: 'livre', nome: `  ${'a'.repeat(100)}`, como: 'b'.repeat(1000) });
        expect(r.nome).toBe('a'.repeat(60)); expect(r.como).toBe('b'.repeat(300));
    });
    it('exige só com true literal, e nunca no tipo livre; sem chaves extras nem undefined', () => {
        for (const v of [false, 'true', 1, {}, undefined]) expect('exige' in normalizarOrigemAdaptacao(ref({ exige: v }))).toBe(false);
        expect(normalizarOrigemAdaptacao(ref({ exige: true, lixo: 1 }))).toStrictEqual({ tipo: 'poder', id: 'p1', nome: 'Poder A', exige: true });
        expect(normalizarOrigemAdaptacao({ tipo: 'livre', nome: 'Treino', exige: true, id: 'z' })).toStrictEqual({ tipo: 'livre', nome: 'Treino' });
    });
    it('livre só com "como" é mantida; unicode e id numérico passam', () => {
        expect(normalizarOrigemAdaptacao({ tipo: 'livre', como: 'sangue 🧬' })).toStrictEqual({ tipo: 'livre', nome: '', como: 'sangue 🧬' });
        expect(normalizarOrigemAdaptacao({ tipo: 'poder', id: 7 }).id).toBe('7');
    });
});

describe('origemDaAdaptacao: busca e categoria ao vivo', () => {
    it('sem origem, sem ficha ou poderes inválidos devolve null', () => {
        for (const f of [null, undefined, {}, { combate: {} }, { poderes: 'x' }, { poderes: [null, 3] }]) expect(origemDaAdaptacao(f)).toBeNull();
        expect(rotuloOrigemAdaptacao(null)).toBe('');
    });
    it('acha pelo id (id tem prioridade sobre o nome) e usa o nome atual do item', () => {
        const f = fichaCom([item({ id: 'x', nome: 'Poder A' }), item({ nome: 'Renomeado' })], ref());
        expect(origemDaAdaptacao(f).nome).toBe('Renomeado');
    });
    it('id numérico no item casa com id texto gravado', () => {
        expect(origemDaAdaptacao(fichaCom([item({ id: 5 })], ref({ id: '5' }))).falta).toBe(false);
    });
    it('id mudou: acha pelo nome, sem diferenciar maiúsculas', () => {
        const o = origemDaAdaptacao(fichaCom([item({ id: 'novo', nome: 'PODER a' })], ref()));
        expect(o.falta).toBe(false); expect(o.item.id).toBe('novo');
    });
    it('mudar a categoria do item muda rótulo e ícone', () => {
        const f = fichaCom([item()], ref());
        expect(rotuloOrigemAdaptacao(f)).toBe('Poder A (Poder)'); expect(origemDaAdaptacao(f).icone).toBe('✨');
        f.poderes[0].categoria = 'infinity';
        expect(rotuloOrigemAdaptacao(f)).toBe('Poder A (Infinity)'); expect(origemDaAdaptacao(f).icone).toBe('♾️');
        f.poderes[0].categoria = 'singularidade';
        expect(rotuloOrigemAdaptacao(f)).toBe('Poder A (Singularidade)'); expect(origemDaAdaptacao(f).icone).toBe('🌌');
    });
    it('livre: sem categoria, ícone padrão, nunca exige', () => {
        const f = fichaCom([], { tipo: 'livre', nome: 'Treino', como: 'repetição' });
        expect(origemDaAdaptacao(f)).toMatchObject({ icone: '🧬', categoria: '', como: 'repetição', exige: false, podeExigir: false, automatica: false });
        expect(rotuloOrigemAdaptacao(f)).toBe('Treino');
    });
    it('origem automática do modelo (ligou === true), e a escolhida vence', () => {
        const modelo = item({ id: 'm', nome: 'Modelo A', modelo: { adaptacao: { ligou: true } } });
        const f = fichaCom([item(), modelo]);
        expect(origemDaAdaptacao(f)).toMatchObject({ nome: 'Modelo A', automatica: true, exige: false });
        f.combate.adaptacaoOrigem = ref();
        expect(origemDaAdaptacao(f)).toMatchObject({ nome: 'Poder A', automatica: false });
    });
    it('modelo com ligou false/"true" não vira origem', () => {
        for (const ligou of [false, 'true', undefined]) expect(origemDaAdaptacao(fichaCom([item({ modelo: { adaptacao: { ligou } } })]))).toBeNull();
    });
    it('item fora da ficha: falta, com o nome gravado', () => {
        const o = origemDaAdaptacao(fichaCom([], ref()));
        expect(o).toMatchObject({ falta: true, ligado: false, item: null, nome: 'Poder A' });
    });
    it('item sem nome usa o nome gravado', () => {
        expect(origemDaAdaptacao(fichaCom([item({ nome: '' })], ref())).nome).toBe('Poder A');
    });
});

describe('motivoAdaptacaoParada', () => {
    const exige = ref({ exige: true });
    it('ativa ligada ganha', () => expect(motivoAdaptacaoParada(fichaCom([item()], exige))).toBe(''));
    it('ativa desligada para', () => expect(motivoAdaptacaoParada(fichaCom([item({ ativa: false })], exige))).toBe('Poder A está desligado(a) ou anulado(a)'));
    it('ativa anulada para mesmo ligada', () => {
        const f = fichaCom([item()], exige);
        f.anulacoes = [{ id: 'a1', fonte: 'Vilao', ref: { campo: 'poderes', id: 'p1', nome: 'Poder A' }, em: Date.now() }];
        expect(motivoAdaptacaoParada(f)).toMatch(/anulado/);
    });
    it('item que saiu da ficha para', () => expect(motivoAdaptacaoParada(fichaCom([], exige))).toBe('Poder A não está mais na ficha'));
    it('passiva nunca para (desligada, ausente, automática, sem origem)', () => {
        expect(motivoAdaptacaoParada(fichaCom([item({ ativa: false })], ref()))).toBe('');
        expect(motivoAdaptacaoParada(fichaCom([], ref()))).toBe('');
        expect(motivoAdaptacaoParada(fichaCom([item({ ativa: false, modelo: { adaptacao: { ligou: true } } })]))).toBe('');
        expect(motivoAdaptacaoParada({})).toBe('');
    });
    it('uso direto ignora exige', () => {
        const f = fichaCom([item({ ativa: false, uso: 'direto' })], exige);
        expect(motivoAdaptacaoParada(f)).toBe('');
        expect(origemDaAdaptacao(f)).toMatchObject({ exige: false, podeExigir: false });
    });
});

describe('textoComOrigem', () => {
    it('cita item comum e livre', () => {
        expect(textoComOrigem(fichaCom([item()], ref()), FRASE)).toBe('Adaptação de Poder A (Poder): +5% neste turno');
        expect(textoComOrigem(fichaCom([], { tipo: 'livre', nome: 'Treino' }), FRASE)).toBe('Adaptação de Treino: +5% neste turno');
    });
    it.each([
        ['item secreto', { secreta: true }],
        ['genjutsu', { genjutsu: { rank: 1, sentidos: ['visao'] } }],
        ['direto.secreta', { uso: 'direto', direto: { secreta: true } }],
        ['Habilidade de Raça', { categoria: 'habilidadeRaca' }],
    ])('não cita %s', (_, extra) => {
        expect(textoComOrigem(fichaCom([item(extra)], ref()), FRASE)).toBe(FRASE);
    });
    it('não cita item que saiu da ficha, origem automática nem sem origem', () => {
        expect(textoComOrigem(fichaCom([], ref()), FRASE)).toBe(FRASE);
        expect(textoComOrigem(fichaCom([item({ modelo: { adaptacao: { ligou: true } } })]), FRASE)).toBe(FRASE);
        expect(textoComOrigem({}, FRASE)).toBe(FRASE);
        expect(textoComOrigem({}, undefined)).toBe('');
    });
    it('nome com $& / $1 entra literal', () => {
        const nome = "A $& $1 $' $$";
        expect(textoComOrigem(fichaCom([item({ nome })], ref()), FRASE)).toBe(`Adaptação de ${nome} (Poder): +5% neste turno`);
    });
});

describe('opcoesDeOrigem', () => {
    it('ordem singularidade, infinity, poder e depois o resto', () => {
        const f = { poderes: [
            item({ id: 'h', categoria: 'habilidade' }), item({ id: 'p', categoria: 'poder' }), item({ id: 'i', categoria: 'Infinities' }),
            item({ id: 's', categoria: 'singularidade' }), item({ id: 'f', categoria: 'forma' }),
        ] };
        expect(opcoesDeOrigem(f).map(g => g.categoria)).toEqual(['singularidade', 'infinity', 'poder', 'habilidade', 'forma']);
    });
    it('ignora item sem id; sem nome vira "Sem nome"; id 0 vale', () => {
        const g = opcoesDeOrigem({ poderes: [{ nome: 'a' }, { id: '', nome: 'b' }, { id: null, nome: 'c' }, { id: 0 }, null] });
        expect(g.flatMap(x => x.itens)).toEqual([{ id: '0', nome: 'Sem nome' }]);
    });
    it('poderes ausente ou não-array devolve []', () => {
        for (const f of [undefined, null, {}, { poderes: null }, { poderes: 'abc' }, { poderes: { a: item() } }]) expect(opcoesDeOrigem(f)).toEqual([]);
    });
});

describe('definirOrigemAdaptacao', () => {
    it('grava normalizado e cria combate', () => {
        const f = {};
        definirOrigemAdaptacao(f, ref({ exige: 'x', lixo: 1 }));
        expect(f.combate.adaptacaoOrigem).toStrictEqual({ tipo: 'poder', id: 'p1', nome: 'Poder A' });
    });
    it('null ou lixo apaga a chave; ficha nula não lança', () => {
        for (const v of [null, undefined, {}, { tipo: 'livre' }]) {
            const f = fichaCom([], ref());
            definirOrigemAdaptacao(f, v);
            expect('adaptacaoOrigem' in f.combate).toBe(false);
        }
        expect(() => definirOrigemAdaptacao(null, ref())).not.toThrow();
    });
    it('funciona num rascunho Immer sem mutar a base', () => {
        const base = { poderes: [item()] };
        const novo = produce(base, (d) => { definirOrigemAdaptacao(d, ref({ exige: true })); });
        expect(novo.combate.adaptacaoOrigem).toStrictEqual(ref({ exige: true }));
        expect(base.combate).toBeUndefined();
        const apagado = produce(novo, (d) => { definirOrigemAdaptacao(d, null); });
        expect(apagado.combate).toEqual({});
    });
});
