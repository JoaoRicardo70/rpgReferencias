import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import useStore from '../stores/useStore';
import useAdaptacaoPorTipo from './useAdaptacaoPorTipo';
import * as sync from '../services/firebase-sync';
import { resistenciaInfinita } from '../core/adaptacaoInfinita';

// QA - useAdaptacaoPorTipo com as regras da Adaptação Infinita (contagem por nível, condições, queda e zerar fora da luta).

vi.mock('../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarCamposPersonagem: vi.fn(),
    salvarFichaAlvoSilencioso: vi.fn(),
    enviarParaFeed: vi.fn(),
    chaveAgoraDoFeed: vi.fn(() => 'k0100'),
}));

const regras = (...ids) => Object.fromEntries(ids.map(id => [id, true]));
const dano = (chave, extra = {}) => ({ tipo: 'dano', _chave: chave, ts: Date.now() - 1000, nome: 'Vilao', alvoNome: 'Heroi', elemento: 'Fogo', ...extra });
// Sem o efeito adaptacao_tipo: só as regras ligam a contagem.
const fichaHeroi = (ids = ['resistencia'], extra = {}, combate = {}) => ({ iniciativa: 5, vida: { base: 1000, atual: 1000 }, condicoes: [], poderes: [], combate: { adaptacaoRegras: regras(...ids), ...combate }, ...extra });
const montar = (ficha = fichaHeroi(), estado = {}) => {
    useStore.setState({ meuNome: 'Heroi', minhaFicha: ficha, personagens: {}, feedCombate: [dano('k0010')], isMestre: false, userLogado: 'heroi@x', mesaCriador: '', avisosAcao: [], ...estado });
    return renderHook(() => useAdaptacaoPorTipo());
};
const feed = (...novos) => act(() => { useStore.setState({ feedCombate: [...useStore.getState().feedCombate, ...novos] }); });
const mudarFicha = (fn) => act(() => { useStore.getState().updateFicha(fn); });
const ficha = () => useStore.getState().minhaFicha;
const dados = () => ficha().combate && ficha().combate.adaptacaoTipos;
const avisos = () => useStore.getState().avisosAcao.map(a => a.texto);

beforeEach(() => { vi.clearAllMocks(); sync.chaveAgoraDoFeed.mockReturnValue('k0100'); });
afterEach(() => cleanup());

describe('contagem por nível com as regras (sem o efeito adaptacao_tipo)', () => {
    it('regra resistencia liga a contagem: marco ao montar, depois niveis e total', () => {
        montar();
        expect(dados().marco).toBe('k0100');
        expect(dados().niveis).toBeUndefined();
        feed(dano('k0101'), dano('k0102'), dano('k0103', { elemento: 'Escuridão' }));
        expect(dados().niveis).toEqual({ 'basicos:fogo': 2, 'primordiais:trevas': 1 });
        expect(dados().total).toBe(3);
        expect(resistenciaInfinita(ficha(), 'Fogo').percentual).toBe(50);
    });
    it('regra ca ou queda também ligam a contagem', () => {
        montar(fichaHeroi(['ca']));
        feed(dano('k0101'));
        expect(dados().total).toBe(1);
        cleanup();
        montar(fichaHeroi(['queda']));
        feed(dano('k0101'));
        expect(dados().niveis).toEqual({ 'basicos:fogo': 1 });
    });
    it('só regras que não leem golpes (acerto): nada é contado nem gravado', () => {
        montar(fichaHeroi(['acerto']));
        feed(dano('k0101'));
        expect(dados()).toBeUndefined();
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('o mesmo golpe não conta duas vezes (re-render e Feed repetido)', () => {
        const { rerender } = montar();
        feed(dano('k0101'));
        rerender();
        act(() => { useStore.setState({ feedCombate: [...useStore.getState().feedCombate] }); });
        expect(dados().total).toBe(1);
    });
    it('golpe que atingiu outra pessoa não conta', () => {
        montar();
        feed(dano('k0101', { alvoNome: 'Aliado' }));
        expect(dados().total).toBeUndefined();
    });
});

describe('condições e queda', () => {
    it('condição aplicada conta sem golpe novo no Feed', () => {
        montar();
        mudarFicha((f) => { f.condicoes = [{ id: 'queimado', stacks: 1 }]; });
        expect(dados().estados).toEqual({ queimado: 1 });
        expect(dados().fotoEstados).toEqual({ queimado: 1 });
        // Re-render sem mudança: não reconta.
        act(() => { useStore.setState({ feedCombate: [...useStore.getState().feedCombate] }); });
        expect(dados().estados).toEqual({ queimado: 1 });
    });
    it('subida de stacks conta mais uma; sair e voltar conta mais uma', () => {
        montar();
        mudarFicha((f) => { f.condicoes = [{ id: 'queimado', stacks: 1 }]; });
        mudarFicha((f) => { f.condicoes = [{ id: 'queimado', stacks: 2 }]; });
        mudarFicha((f) => { f.condicoes = []; });
        mudarFicha((f) => { f.condicoes = [{ id: 'queimado', stacks: 1 }]; });
        expect(dados().estados.queimado).toBe(3);
    });
    it('condição junto com golpe novo também conta', () => {
        montar();
        act(() => {
            useStore.getState().updateFicha((f) => { f.condicoes = [{ id: 'lento', stacks: 1 }]; });
            useStore.setState({ feedCombate: [...useStore.getState().feedCombate, dano('k0101')] });
        });
        expect(dados().total).toBe(1);
        expect(dados().estados).toEqual({ lento: 1 });
    });
    it('queda: Vida a 0 deixa imune a tudo e manda aviso + Feed uma vez', () => {
        montar(fichaHeroi(['queda']));
        feed(dano('k0101'), dano('k0102', { elemento: 'Vida' }));
        mudarFicha((f) => { f.condicoes = [{ id: 'lento', stacks: 1 }]; });
        mudarFicha((f) => { f.vida.atual = 0; });
        expect(dados().caido).toBe(true);
        expect(dados().imunes).toEqual({ 'basicos:fogo': true, 'astrais:vida': true });
        expect(dados().imunesEstados).toEqual({ lento: true });
        expect(avisos().filter(t => t.includes('caiu a 0 de Vida'))).toHaveLength(1);
        expect(sync.enviarParaFeed).toHaveBeenCalledTimes(1);
        expect(sync.enviarParaFeed.mock.calls[0][0]).toMatchObject({ tipo: 'sistema', nome: 'Heroi' });
        act(() => { useStore.setState({ feedCombate: [...useStore.getState().feedCombate] }); });
        expect(sync.enviarParaFeed).toHaveBeenCalledTimes(1);
        expect(resistenciaInfinita(ficha(), 'Vida').percentual).toBe(100);
    });
    it('queda vinda junto com o golpe que derrubou: o elemento desse golpe também fica imune', () => {
        montar(fichaHeroi(['queda']));
        act(() => {
            useStore.getState().updateFicha((f) => { f.vida.atual = 0; });
            useStore.setState({ feedCombate: [...useStore.getState().feedCombate, dano('k0101', { elemento: 'Raio' })] });
        });
        expect(dados().imunes).toEqual({ 'basicos:raio': true });
    });
    it('sem resistencia/queda, condição não conta (regra ca)', () => {
        montar(fichaHeroi(['ca']));
        mudarFicha((f) => { f.condicoes = [{ id: 'queimado', stacks: 1 }]; });
        expect(dados().estados).toBeUndefined();
    });
});

describe('fora da luta zera', () => {
    it('iniciativa 0: some adaptacaoTipos, adaptacaoInfinita e adaptacaoAnalise; regras ficam', () => {
        montar(fichaHeroi(['resistencia', 'acerto']));
        feed(dano('k0101'));
        mudarFicha((f) => { f.combate.adaptacaoInfinita = { turnos: 3 }; f.combate.adaptacaoAnalise = { dificuldade: 2, gastas: 1 }; });
        mudarFicha((f) => { f.iniciativa = 0; });
        expect(ficha().combate.adaptacaoTipos).toBeUndefined();
        expect(ficha().combate.adaptacaoInfinita).toBeUndefined();
        expect(ficha().combate.adaptacaoAnalise).toBeUndefined();
        expect(ficha().combate.adaptacaoRegras).toEqual({ resistencia: true, acerto: true });
    });
    it('só a análise (sem adaptacaoTipos) também é zerada fora da luta', () => {
        montar(fichaHeroi(['analise'], { iniciativa: 0 }, { adaptacaoAnalise: { dificuldade: 2, gastas: 0 } }));
        expect(ficha().combate.adaptacaoAnalise).toBeUndefined();
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
    });
    it('fora da luta sem nada: não grava', () => {
        montar(fichaHeroi(['acerto'], { iniciativa: 0 }));
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
    });
});

describe('NPCs (criador da mesa)', () => {
    const comoCriador = { isMestre: true, userLogado: 'm@x', mesaCriador: 'm@x' };
    const npc = (ids = ['resistencia'], extra = {}, combate = {}) => ({ ...fichaHeroi(ids, extra, combate), isNPC: true });
    it('conta o nível do NPC e grava só combate/adaptacaoTipos', () => {
        montar(fichaHeroi(['acerto']), { ...comoCriador, meuNome: 'Mestre', personagens: { Goblin: npc(['resistencia'], {}, { adaptacaoTipos: { marco: 'k0100' } }) } });
        feed(dano('k0101', { alvoNome: 'Goblin' }));
        const ultima = sync.salvarCamposPersonagem.mock.calls.at(-1);
        expect(ultima[0]).toBe('Goblin');
        expect(Object.keys(ultima[1])).toEqual(['combate/adaptacaoTipos']);
        expect(ultima[1]['combate/adaptacaoTipos']).toMatchObject({ niveis: { 'basicos:fogo': 1 }, total: 1 });
    });
    it('NPC fora da luta com adaptacaoInfinita/adaptacaoAnalise: grava null nos três caminhos', () => {
        const goblin = npc(['acerto'], { iniciativa: 0 }, { adaptacaoTipos: { marco: 'k1' }, adaptacaoInfinita: { turnos: 2 }, adaptacaoAnalise: { dificuldade: 1, gastas: 0 } });
        montar(fichaHeroi(['acerto']), { ...comoCriador, meuNome: 'Mestre', personagens: { Goblin: goblin } });
        const ultima = sync.salvarCamposPersonagem.mock.calls.at(-1);
        expect(ultima[0]).toBe('Goblin');
        expect(ultima[1]).toEqual({ 'combate/adaptacaoTipos': null, 'combate/adaptacaoInfinita': null, 'combate/adaptacaoAnalise': null });
    });
    it('NPC fora da luta só com adaptacaoInfinita: grava null nela (e adaptacaoTipos null)', () => {
        const goblin = npc(['acerto'], { iniciativa: 0 }, { adaptacaoInfinita: { turnos: 2 } });
        montar(fichaHeroi(['acerto']), { ...comoCriador, meuNome: 'Mestre', personagens: { Goblin: goblin } });
        const ultima = sync.salvarCamposPersonagem.mock.calls.at(-1);
        expect(ultima[1]['combate/adaptacaoInfinita']).toBeNull();
        expect(ultima[1]).not.toHaveProperty('combate/adaptacaoAnalise');
    });
    it('queda do NPC manda o texto ao Feed com o nome dele', () => {
        const goblin = npc(['queda'], { vida: { base: 1000, atual: 0 } }, { adaptacaoTipos: { marco: 'k0100', niveis: { 'basicos:fogo': 1 } } });
        montar(fichaHeroi(['acerto']), { ...comoCriador, meuNome: 'Mestre', personagens: { Goblin: goblin } });
        expect(sync.enviarParaFeed).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'sistema', nome: 'Goblin' }));
        const ultima = sync.salvarCamposPersonagem.mock.calls.at(-1);
        expect(ultima[1]['combate/adaptacaoTipos']).toMatchObject({ caido: true, imunes: { 'basicos:fogo': true } });
    });
});
