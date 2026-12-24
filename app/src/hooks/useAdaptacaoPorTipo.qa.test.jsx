import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import useStore from '../stores/useStore';
import useAdaptacaoPorTipo from './useAdaptacaoPorTipo';
import * as sync from '../services/firebase-sync';

// QA - useAdaptacaoPorTipo: conta golpes recebidos por tipo, so na luta, sem recontar.

vi.mock('../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarCamposPersonagem: vi.fn(),
    salvarFichaAlvoSilencioso: vi.fn(),
    enviarParaFeed: vi.fn(),
    chaveAgoraDoFeed: vi.fn(() => 'k0100'),
}));

const EFEITO = (valor = 10, extra = {}) => ({ atributo: 'adaptacao_tipo', propriedade: 'base', valor, nome: 'Conversao', ...extra });
const TETO = (valor) => ({ atributo: 'adaptacao_tipo_teto', propriedade: 'base', valor });
const poder = (efeitos, ativa = true) => ({ id: 1, nome: 'Adapt', ativa, efeitos });
const AGORA = Date.now();
const dano = (chave, extra = {}) => ({ tipo: 'dano', _chave: chave, ts: Date.now() - 1000, nome: 'Vilao', alvoNome: 'Heroi', elemento: 'raio', ...extra });

const fichaHeroi = (extra = {}) => ({ iniciativa: 5, vida: { base: 1000, atual: 1000 }, combate: {}, poderes: [poder([EFEITO(10)])], ...extra });
const fichaSem = (extra = {}) => ({ iniciativa: 5, vida: { base: 1000, atual: 1000 }, combate: {}, poderes: [], ...extra });
const npc = (extra = {}) => ({ ...fichaHeroi(), isNPC: true, ...extra });
const comoCriador = (extra = {}) => ({ isMestre: true, userLogado: 'mestre@multiverso.rpg', mesaCriador: 'mestre@multiverso.rpg', ...extra });

const montar = (estado = {}, opcoes = {}) => {
    useStore.setState({ meuNome: 'Heroi', minhaFicha: fichaHeroi(), personagens: {}, feedCombate: [dano('k0010'), dano('k0020')], isMestre: false, userLogado: 'heroi@multiverso.rpg', mesaCriador: '', avisosAcao: [], ...estado });
    return renderHook(() => useAdaptacaoPorTipo(), opcoes);
};
const feed = (...novos) => act(() => { useStore.setState({ feedCombate: [...useStore.getState().feedCombate, ...novos] }); });
const ficha = () => useStore.getState().minhaFicha;
const dados = () => ficha().combate && ficha().combate.adaptacaoTipos;
const golpes = () => (dados() && dados().golpes) || {};
const avisos = () => useStore.getState().avisosAcao.map(a => a.texto);
const gravacoes = () => sync.salvarCamposPersonagem.mock.calls;
const ultimaGravacao = () => gravacoes().at(-1);

beforeEach(() => { vi.clearAllMocks(); sync.chaveAgoraDoFeed.mockReturnValue('k0100'); });
afterEach(() => cleanup());

describe('useAdaptacaoPorTipo: a propria ficha', () => {
    it('o historico do Feed nao conta ao montar: so grava o marco do "agora"', () => {
        montar();
        expect(dados().marco).toBe('k0100');
        expect(golpes()).toEqual({});
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
    });

    it('golpe novo no mesmo tipo conta e avisa a % nova', () => {
        montar();
        feed(dano('k0101'));
        expect(golpes()).toEqual({ raio: 1 });
        expect(dados().marco).toBe('k0101');
        expect(avisos()).toHaveLength(1);
        expect(avisos()[0]).toContain('Raio 10%');
    });

    it('cada golpe seguinte soma e avisa a % que subiu', () => {
        montar();
        feed(dano('k0101'));
        feed(dano('k0102'));
        expect(golpes().raio).toBe(2);
        expect(avisos()).toHaveLength(2);
        expect(avisos()[1]).toContain('Raio 20%');
    });

    it('no teto (50%) nao avisa mais, mas continua contando', () => {
        montar();
        ['k0101', 'k0102', 'k0103', 'k0104', 'k0105'].forEach(k => feed(dano(k)));
        expect(avisos()).toHaveLength(5);
        feed(dano('k0106'));
        expect(golpes().raio).toBe(6);
        expect(avisos()).toHaveLength(5);
    });

    it('varios golpes de tipos diferentes juntos contam cada um', () => {
        montar();
        feed(dano('k0101'), dano('k0102', { elemento: 'fogo' }), dano('k0103', { elemento: null, tiposDano: ['cortante'] }), dano('k0104', { elemento: null }));
        expect(golpes()).toEqual({ raio: 1, fogo: 1, 'dano:cortante': 1, fisico: 1 });
        expect(dados().marco).toBe('k0104');
        expect(avisos()).toHaveLength(1);
    });

    it('golpe com varios tipos conta em cada um', () => {
        montar();
        feed(dano('k0101', { elemento: 'fogo', tiposDano: ['magico', 'cortante'] }));
        expect(golpes()).toEqual({ fogo: 1, 'dano:magico': 1, 'dano:cortante': 1 });
    });

    it('nao conta golpe que atingiu outra pessoa, nem dano em si mesmo, nem entradas que nao sao dano', () => {
        montar();
        feed(dano('k0101', { alvoNome: 'Aliado' }), dano('k0102', { nome: 'Heroi', alvoNome: 'Heroi' }),
            { tipo: 'sistema', _chave: 'k0103', ts: Date.now(), texto: 'x' }, { tipo: 'acerto', _chave: 'k0104', ts: Date.now(), nome: 'Vilao' });
        expect(golpes()).toEqual({});
        expect(avisos()).toHaveLength(0);
    });

    it('golpe que o Acerto atingiu (alvosArea) conta; o que errou nao', () => {
        montar();
        const acerto = { tipo: 'acerto', _chave: 'k0101', ts: AGORA - 5000, nome: 'Vilao', alvosArea: { a: { nome: 'Heroi', acertou: true } } };
        feed(acerto, dano('k0102', { alvoNome: undefined, golpeAcertoTs: AGORA - 5000, ts: AGORA - 4900 }));
        expect(golpes()).toEqual({ raio: 1 });
        const errou = { tipo: 'acerto', _chave: 'k0103', ts: AGORA - 3000, nome: 'Vilao', alvosArea: { a: { nome: 'Heroi', acertou: false } } };
        feed(errou, dano('k0104', { alvoNome: undefined, golpeAcertoTs: AGORA - 3000, ts: AGORA - 2900 }));
        expect(golpes()).toEqual({ raio: 1 });
    });

    it('nome com caracteres sanitizados casa com a ficha', () => {
        montar({ meuNome: 'Dr_Goblin' });
        feed(dano('k0101', { alvoNome: 'Dr.Goblin' }));
        expect(golpes()).toEqual({ raio: 1 });
    });

    it('o mesmo golpe nunca conta duas vezes: re-render, novo array e copias das entradas', () => {
        const { rerender } = montar();
        feed(dano('k0101'));
        rerender();
        act(() => { useStore.setState({ feedCombate: [...useStore.getState().feedCombate] }); });
        act(() => { useStore.setState({ feedCombate: useStore.getState().feedCombate.map(e => ({ ...e })) }); });
        act(() => { useStore.getState().updateFicha((f) => { f.notas = 'oi'; }); });
        expect(golpes()).toEqual({ raio: 1 });
        expect(avisos()).toHaveLength(1);
    });

    it('React.StrictMode: o golpe conta uma so vez', () => {
        const wrapper = ({ children }) => <React.StrictMode>{children}</React.StrictMode>;
        montar({}, { wrapper });
        expect(dados().marco).toBe('k0100');
        feed(dano('k0101'));
        feed(dano('k0102'));
        expect(golpes()).toEqual({ raio: 2 });
        expect(avisos()).toHaveLength(2);
    });

    it('remontar o hook (desmontar e montar) nao recontar o que ja passou do marco', () => {
        const { unmount } = montar();
        feed(dano('k0101'));
        unmount();
        sync.chaveAgoraDoFeed.mockReturnValue('k0900');
        renderHook(() => useAdaptacaoPorTipo());
        expect(golpes()).toEqual({ raio: 1 });
        expect(dados().marco).toBe('k0101');
        feed(dano('k0102'));
        expect(golpes()).toEqual({ raio: 2 });
    });

    it('copia antiga da ficha (marco velho) chegando do sync: nao reconta o que ja foi contado', () => {
        montar();
        feed(dano('k0101'), dano('k0102'));
        expect(golpes().raio).toBe(2);
        // uma copia anterior: marco k0100 e sem golpes. Os golpes k0101/k0102 voltam a valer para ela (marco+contagem vivem juntos)
        act(() => { useStore.setState({ minhaFicha: fichaHeroi({ combate: { adaptacaoTipos: { marco: 'k0100', golpes: {} } } }) }); });
        expect(golpes().raio).toBe(2);
        expect(dados().marco).toBe('k0102');
    });

    it('golpes de antes de entrar na luta nao contam', () => {
        montar({ minhaFicha: fichaHeroi({ iniciativa: 0 }) });
        feed(dano('k0101'), dano('k0102'));
        expect(dados()).toBeUndefined();
        sync.chaveAgoraDoFeed.mockReturnValue('k0150');
        act(() => { useStore.getState().updateFicha((f) => { f.iniciativa = 7; }); });
        expect(dados().marco).toBe('k0150');
        expect(golpes()).toEqual({});
        feed(dano('k0160'));
        expect(golpes()).toEqual({ raio: 1 });
    });

    it('entrada velha (mais de 2 horas) nao conta', () => {
        montar();
        feed(dano('k0101', { ts: Date.now() - 3 * 60 * 60 * 1000 }));
        expect(golpes()).toEqual({});
    });

    it('chaves menores ou iguais ao marco (historico atrasado) nao contam', () => {
        montar();
        feed(dano('k0099'), dano('k0100'));
        expect(golpes()).toEqual({});
    });

    it('sem chave do Feed (offline / sem mesa) ainda nao comeca a contar', () => {
        sync.chaveAgoraDoFeed.mockReturnValue('');
        montar();
        expect(dados()).toBeUndefined();
        feed(dano('k0101'));
        expect(golpes()).toEqual({});
    });

    it('ficha sem o efeito: nada e gravado nem contado', () => {
        montar({ minhaFicha: fichaSem() });
        feed(dano('k0101'));
        expect(dados()).toBeUndefined();
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
    });

    it('sem nome ou sem ficha: nao quebra', () => {
        expect(() => montar({ meuNome: '' })).not.toThrow();
        expect(() => montar({ minhaFicha: null })).not.toThrow();
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
    });

    it('sem laco: depois de contar, nada novo = nenhuma gravacao nem mudanca de referencia', () => {
        montar();
        feed(dano('k0101'));
        const antes = sync.salvarFichaSilencioso.mock.calls.length;
        const ref = ficha();
        act(() => { useStore.setState({ feedCombate: [...useStore.getState().feedCombate] }); });
        act(() => { useStore.setState({ personagens: { X: fichaSem() } }); });
        expect(sync.salvarFichaSilencioso.mock.calls.length).toBe(antes);
        expect(ficha()).toBe(ref);
    });

    it('teto personalizado de 100 chega a imunidade e o aviso para no teto', () => {
        montar({ minhaFicha: fichaHeroi({ poderes: [poder([EFEITO(50), TETO(100)])] }) });
        feed(dano('k0101'));
        feed(dano('k0102'));
        feed(dano('k0103'));
        expect(golpes().raio).toBe(3);
        expect(avisos()).toHaveLength(2);
        expect(avisos()[1]).toContain('Raio 100%');
    });
});

describe('useAdaptacaoPorTipo: desligar e religar o efeito', () => {
    const ligar = (ativa) => act(() => { useStore.getState().updateFicha((f) => { f.poderes[0].ativa = ativa; }); });

    it('desligar pausa sem perder o acumulado; golpes durante o desligamento nao contam', () => {
        montar();
        feed(dano('k0101'));
        ligar(false);
        feed(dano('k0102'), dano('k0103'));
        expect(golpes()).toEqual({ raio: 1 });
    });

    it('religar nao conta o que passou enquanto estava desligado, mas volta a contar dali em diante', () => {
        montar();
        feed(dano('k0101'));
        ligar(false);
        feed(dano('k0102'));
        sync.chaveAgoraDoFeed.mockReturnValue('k0200');
        ligar(true);
        expect(golpes()).toEqual({ raio: 1 });
        expect(dados().marco).toBe('k0200');
        feed(dano('k0201'));
        expect(golpes()).toEqual({ raio: 2 });
    });

    it('desligar e religar sem nenhum golpe no meio tambem preserva o acumulado', () => {
        montar();
        feed(dano('k0101'));
        ligar(false);
        sync.chaveAgoraDoFeed.mockReturnValue('k0150');
        ligar(true);
        expect(golpes()).toEqual({ raio: 1 });
    });

    it('religar com golpe contado depois do religamento avisa a % somada', () => {
        montar();
        feed(dano('k0101'));
        ligar(false);
        sync.chaveAgoraDoFeed.mockReturnValue('k0200');
        ligar(true);
        feed(dano('k0201'));
        expect(avisos().at(-1)).toContain('Raio 20%');
    });
});

describe('useAdaptacaoPorTipo: zerar ao sair da luta', () => {
    it('iniciativa volta a 0: zera o acumulado e o marco', () => {
        montar();
        feed(dano('k0101'));
        expect(golpes().raio).toBe(1);
        act(() => { useStore.getState().updateFicha((f) => { f.iniciativa = 0; }); });
        expect(dados()).toBeUndefined();
        feed(dano('k0102'));
        expect(dados()).toBeUndefined();
    });

    it('depois de sair, uma nova luta comeca do zero e do "agora"', () => {
        montar();
        feed(dano('k0101'));
        act(() => { useStore.getState().updateFicha((f) => { f.iniciativa = 0; }); });
        sync.chaveAgoraDoFeed.mockReturnValue('k0300');
        act(() => { useStore.getState().updateFicha((f) => { f.iniciativa = 4; }); });
        expect(dados()).toEqual({ marco: 'k0300' });
        feed(dano('k0301'));
        expect(golpes()).toEqual({ raio: 1 });
    });

    it('sair da luta sem efeito e sem dados nao grava nada', () => {
        montar({ minhaFicha: fichaSem({ iniciativa: 0 }) });
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
    });
});

describe('useAdaptacaoPorTipo: NPCs', () => {
    it('so o criador da mesa grava, e so em combate/adaptacaoTipos', () => {
        montar({ ...comoCriador(), minhaFicha: fichaSem(), personagens: { Goblin: npc() } });
        expect(gravacoes()).toHaveLength(1); // o marco inicial
        expect(Object.keys(ultimaGravacao()[1])).toEqual(['combate/adaptacaoTipos']);
        expect(ultimaGravacao()[0]).toBe('Goblin');
        expect(ultimaGravacao()[1]['combate/adaptacaoTipos']).toEqual({ marco: 'k0100' });
    });

    it('conta golpes recebidos pelo NPC (alvoNome) e grava o acumulado', () => {
        const goblin = npc();
        montar({ ...comoCriador(), minhaFicha: fichaSem(), personagens: { Goblin: goblin } });
        act(() => { useStore.setState({ personagens: { Goblin: npc({ combate: { adaptacaoTipos: { marco: 'k0100' } } }) } }); });
        sync.salvarCamposPersonagem.mockClear();
        feed(dano('k0101', { alvoNome: 'Goblin' }));
        expect(gravacoes()).toHaveLength(1);
        const [nome, campos] = ultimaGravacao();
        expect(nome).toBe('Goblin');
        expect(Object.keys(campos)).toEqual(['combate/adaptacaoTipos']);
        expect(campos['combate/adaptacaoTipos']).toMatchObject({ marco: 'k0101', golpes: { raio: 1 } });
    });

    it('nao grava nada quando o golpe atingiu outra pessoa', () => {
        montar({ ...comoCriador(), minhaFicha: fichaSem(), personagens: { Goblin: npc({ combate: { adaptacaoTipos: { marco: 'k0100' } } }) } });
        feed(dano('k0101', { alvoNome: 'Heroi' }));
        expect(gravacoes()).toHaveLength(0);
    });

    it('sem laco: sem novidade no Feed ou nos personagens nao grava de novo', () => {
        montar({ ...comoCriador(), minhaFicha: fichaSem(), personagens: { Goblin: npc({ combate: { adaptacaoTipos: { marco: 'k0100' } } }) } });
        feed(dano('k0101', { alvoNome: 'Goblin' }));
        sync.salvarCamposPersonagem.mockClear();
        act(() => { useStore.setState({ personagens: { Goblin: npc({ combate: { adaptacaoTipos: { marco: 'k0101', golpes: { raio: 1 } } } }) } }); });
        act(() => { useStore.setState({ feedCombate: [...useStore.getState().feedCombate] }); });
        expect(gravacoes()).toHaveLength(0);
    });

    it('NPC fora da luta com dados antigos: grava null (zera)', () => {
        montar({ ...comoCriador(), minhaFicha: fichaSem(), personagens: { Goblin: npc({ iniciativa: 0, combate: { adaptacaoTipos: { marco: 'k1', golpes: { raio: 2 } } } }) } });
        expect(gravacoes()).toHaveLength(1);
        expect(ultimaGravacao()[1]).toEqual({ 'combate/adaptacaoTipos': null });
    });

    it('NPC fora da luta e sem dados: nao grava', () => {
        montar({ ...comoCriador(), minhaFicha: fichaSem(), personagens: { Goblin: npc({ iniciativa: 0 }) } });
        expect(gravacoes()).toHaveLength(0);
    });

    it('NPC sem o efeito nao grava', () => {
        montar({ ...comoCriador(), minhaFicha: fichaSem(), personagens: { Goblin: npc({ poderes: [] }) } });
        feed(dano('k0101', { alvoNome: 'Goblin' }));
        expect(gravacoes()).toHaveLength(0);
    });

    it('segundo Mestre, jogador comum, sem login ou Mestre em Modo Jogador nao gravam NPCs', () => {
        const casos = [
            { isMestre: true, userLogado: 'outro@multiverso.rpg', mesaCriador: 'mestre@multiverso.rpg' },
            { isMestre: false, userLogado: 'mestre@multiverso.rpg', mesaCriador: 'mestre@multiverso.rpg' },
            { isMestre: true, userLogado: null, mesaCriador: '' },
            { isMestre: true, userLogado: '', mesaCriador: '' },
        ];
        casos.forEach((c) => {
            cleanup(); vi.clearAllMocks(); sync.chaveAgoraDoFeed.mockReturnValue('k0100');
            montar({ ...c, minhaFicha: fichaSem(), personagens: { Goblin: npc({ combate: { adaptacaoTipos: { marco: 'k0100' } } }) } });
            feed(dano('k0101', { alvoNome: 'Goblin' }));
            expect(gravacoes()).toHaveLength(0);
        });
    });

    it('jogador (nao-NPC) em personagens nunca e gravado pelo Mestre', () => {
        montar({ ...comoCriador(), minhaFicha: fichaSem(), personagens: { Aliado: fichaHeroi() } });
        feed(dano('k0101', { alvoNome: 'Aliado' }));
        expect(gravacoes()).toHaveLength(0);
    });

    it('NPC marcado por bio.mesa === "npc" tambem vale', () => {
        montar({ ...comoCriador(), minhaFicha: fichaSem(), personagens: { Capanga: { ...fichaHeroi(), bio: { mesa: 'npc' } } } });
        expect(gravacoes()).toHaveLength(1);
    });

    it('nome do NPC com caracteres especiais casa com o alvo do golpe', () => {
        montar({ ...comoCriador(), minhaFicha: fichaSem(), personagens: { Goblin_1: npc({ combate: { adaptacaoTipos: { marco: 'k0100' } } }) } });
        feed(dano('k0101', { alvoNome: 'Goblin.1' }));
        expect(gravacoes()).toHaveLength(1);
        expect(ultimaGravacao()[1]['combate/adaptacaoTipos'].golpes).toEqual({ raio: 1 });
    });

    it('NPC que desliga o efeito pausa e, ao religar, nao conta o que passou', () => {
        const comEfeito = (ativa, extra = {}) => npc({ poderes: [poder([EFEITO(10)], ativa)], ...extra });
        montar({ ...comoCriador(), minhaFicha: fichaSem(), personagens: { Goblin: comEfeito(true, { combate: { adaptacaoTipos: { marco: 'k0100' } } }) } });
        act(() => { useStore.setState({ personagens: { Goblin: comEfeito(false, { combate: { adaptacaoTipos: { marco: 'k0100', golpes: {} } } }) } }); });
        feed(dano('k0101', { alvoNome: 'Goblin' }));
        expect(gravacoes()).toHaveLength(0);
        sync.chaveAgoraDoFeed.mockReturnValue('k0200');
        act(() => { useStore.setState({ personagens: { Goblin: comEfeito(true, { combate: { adaptacaoTipos: { marco: 'k0100', golpes: {} } } }) } }); });
        expect(ultimaGravacao()[1]['combate/adaptacaoTipos']).toEqual({ marco: 'k0200', golpes: {} });
        sync.salvarCamposPersonagem.mockClear();
        act(() => { useStore.setState({ personagens: { Goblin: comEfeito(true, { combate: { adaptacaoTipos: { marco: 'k0200', golpes: {} } } }) } }); });
        feed(dano('k0201', { alvoNome: 'Goblin' }));
        expect(ultimaGravacao()[1]['combate/adaptacaoTipos'].golpes).toEqual({ raio: 1 });
    });

    it('perder o papel de criador para de gravar', () => {
        montar({ ...comoCriador(), minhaFicha: fichaSem(), personagens: { Goblin: npc({ combate: { adaptacaoTipos: { marco: 'k0100' } } }) } });
        act(() => { useStore.setState({ isMestre: false }); });
        feed(dano('k0101', { alvoNome: 'Goblin' }));
        expect(gravacoes()).toHaveLength(0);
    });

    it('o NPC nao e aplicado na propria ficha do Mestre e nao mexe nas fichas do store', () => {
        const goblin = npc({ combate: { adaptacaoTipos: { marco: 'k0100' } } });
        montar({ ...comoCriador(), minhaFicha: fichaSem(), personagens: { Goblin: goblin } });
        feed(dano('k0101', { alvoNome: 'Goblin' }));
        expect(useStore.getState().personagens.Goblin.combate.adaptacaoTipos).toEqual({ marco: 'k0100' });
    });
});
