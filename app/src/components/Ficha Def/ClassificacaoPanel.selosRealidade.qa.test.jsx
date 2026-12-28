import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()), salvarCamposPersonagem: vi.fn(), enviarParaFeed: vi.fn(),
}));

import useStore from '../../stores/useStore';
import * as sync from '../../services/firebase-sync';
import ClassificacaoPanel from './ClassificacaoPanel';

// QA — Selos da Realidade (barra do Mestre) e capítulos que sobram só para quem corresponde (página IV).

function montar(ficha, { isMestre = false } = {}) {
    useStore.setState({ meuNome: 'Natsu', minhaFicha: ficha, isMestre, personagens: {}, divisorPoderMesa: 1, avisosAcao: [] });
    return render(<ClassificacaoPanel />);
}
const ficha = () => useStore.getState().minhaFicha;
const tecnicaSelos = () => screen.getByLabelText('Técnica de Realidade (Selos)');
const autoridadeSelos = () => screen.getByLabelText('Autoridade de Realidade (Selos)');
const temCapitulo = (id) => !!document.querySelector(`[data-capitulo="${id}"], [data-parte-capitulos~="${id}"]`);
const partes = () => Array.from(document.querySelectorAll('[data-parte]')).map(b => b.dataset.parte);
const opcoes = (sel) => Array.from(sel.options).map(o => [o.value, o.textContent]);

beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, personagens: {}, avisosAcao: [] }); });

describe('Selos de Realidade — o que mostram', () => {
    it('opções: Técnica 0..4 e Autoridade automática + as quatro', () => {
        montar({ hierarquia: {} }, { isMestre: true });
        expect(opcoes(tecnicaSelos()).map(o => o[0])).toEqual(['0', '1', '2', '3', '4']);
        expect(opcoes(tecnicaSelos())[0][1]).toBe('Nenhuma');
        expect(opcoes(autoridadeSelos()).map(o => o[0])).toEqual(['', 'comum', 'filho', 'singularidade', 'divindade']);
        expect(autoridadeSelos().options[0].textContent).toBe('Autoridade automática (Comum)');
        expect(tecnicaSelos().value).toBe('0');
        expect(autoridadeSelos().value).toBe('');
    });
    it('Grau 0: a automática diz A Singularidade, mesmo com outra marcada', () => {
        montar({ hierarquia: { singularidade: '0', realidadeAutoridade: 'filho' } }, { isMestre: true });
        expect(autoridadeSelos().options[0].textContent).toBe('Autoridade automática (A Singularidade)');
        expect(autoridadeSelos().value).toBe('filho');
    });
    it('reflete valores gravados e normaliza Técnica fora da faixa', () => {
        montar({ hierarquia: { realidadeTecnica: 9, realidadeAutoridade: 'divindade' } }, { isMestre: true });
        expect(tecnicaSelos().value).toBe('4');
        expect(autoridadeSelos().value).toBe('divindade');
    });
    it('jogador não vê nenhum dos dois selects nem a barra de Selos (mesmo manipulando)', () => {
        montar({ hierarquia: { realidadeTecnica: 2, realidadeAutoridade: 'filho', poder: true } });
        expect(screen.queryByLabelText('Técnica de Realidade (Selos)')).toBeNull();
        expect(screen.queryByLabelText('Autoridade de Realidade (Selos)')).toBeNull();
        expect(screen.queryByRole('group', { name: /Selos da Hierarquia/ })).toBeNull();
    });
});

describe('Selos de Realidade — o que gravam', () => {
    it('Técnica grava Number e salva a cada mudança; voltar a 0 fecha o capítulo', () => {
        montar({ hierarquia: {} }, { isMestre: true });
        expect(temCapitulo('realidade')).toBe(false);
        fireEvent.change(tecnicaSelos(), { target: { value: '2' } });
        expect(ficha().hierarquia.realidadeTecnica).toBe(2);
        expect(typeof ficha().hierarquia.realidadeTecnica).toBe('number');
        expect(tecnicaSelos().value).toBe('2');
        expect(temCapitulo('realidade')).toBe(true);
        fireEvent.change(tecnicaSelos(), { target: { value: '0' } });
        expect(ficha().hierarquia.realidadeTecnica).toBe(0);
        expect(temCapitulo('realidade')).toBe(false);
        expect(sync.salvarFichaSilencioso).toHaveBeenCalledTimes(2);
    });
    it('Autoridade grava string; "" (automática) volta ao padrão e fecha o capítulo para quem não é Grau 0', () => {
        montar({ hierarquia: {} }, { isMestre: true });
        fireEvent.change(autoridadeSelos(), { target: { value: 'singularidade' } });
        expect(ficha().hierarquia.realidadeAutoridade).toBe('singularidade');
        expect(temCapitulo('realidade')).toBe(true);
        fireEvent.change(autoridadeSelos(), { target: { value: '' } });
        expect(ficha().hierarquia.realidadeAutoridade).toBe('');
        expect(autoridadeSelos().value).toBe('');
        expect(temCapitulo('realidade')).toBe(false);
        expect(sync.salvarFichaSilencioso).toHaveBeenCalledTimes(2);
    });
    it('Grau 0: Autoridade Comum marcada fecha o capítulo; automática reabre', () => {
        montar({ hierarquia: { singularidade: '0' } }, { isMestre: true });
        expect(temCapitulo('realidade')).toBe(true);
        fireEvent.change(autoridadeSelos(), { target: { value: 'comum' } });
        expect(temCapitulo('realidade')).toBe(false);
        fireEvent.change(autoridadeSelos(), { target: { value: '' } });
        expect(temCapitulo('realidade')).toBe(true);
    });
    it('não apaga os outros campos da hierarquia ao gravar', () => {
        montar({ hierarquia: { poder: true, poderVertente: 'Elemental', singularidade: '2' }, nome: 'Natsu' }, { isMestre: true });
        fireEvent.change(tecnicaSelos(), { target: { value: '1' } });
        fireEvent.change(autoridadeSelos(), { target: { value: 'filho' } });
        expect(ficha().hierarquia).toEqual({ poder: true, poderVertente: 'Elemental', singularidade: '2', realidadeTecnica: 1, realidadeAutoridade: 'filho' });
        expect(ficha().nome).toBe('Natsu');
    });
    it('ficha sem hierarquia: cria o objeto ao gravar', () => {
        montar({}, { isMestre: true });
        fireEvent.change(autoridadeSelos(), { target: { value: 'divindade' } });
        expect(ficha().hierarquia).toEqual({ realidadeAutoridade: 'divindade' });
    });
});

describe('Capítulos que sobram — só para quem corresponde (Mestre incluído)', () => {
    it('Mestre, ficha sem nada: só Poder/Infinity/Singularidade, sem Comum, Reator, Distorção, Matriz ou Realidade', () => {
        montar({ hierarquia: {} }, { isMestre: true });
        expect(partes()).toEqual(['poder', 'infinity', 'singularidade']);
        for (const id of ['elemental', 'conceitual', 'utilitario', 'realidade', 'acumulativo']) expect(temCapitulo(id)).toBe(false);
    });
    it('Mestre: Poder do Grimório com Vertente Elemental mostra só o Reator no Comum, com o nome dele', () => {
        montar({ hierarquia: {}, poderes: [{ nome: 'Fogo', vertente: 'Elemental' }] }, { isMestre: true });
        expect(partes()).toEqual(['poder', 'infinity', 'singularidade', 'comum']);
        const botao = document.querySelector('[data-parte="comum"]');
        expect(botao.dataset.parteCapitulos).toBe('elemental');
        expect(botao.textContent).toContain('Reator de Ressonância');
        expect(temCapitulo('conceitual')).toBe(false);
        expect(temCapitulo('utilitario')).toBe(false);
    });
    it('Mestre: Habilidade com Vertente não abre capítulo', () => {
        montar({ hierarquia: {}, poderes: [{ nome: 'Corte', categoria: 'habilidade', vertente: 'Conceitual' }] }, { isMestre: true });
        expect(partes()).toEqual(['poder', 'infinity', 'singularidade']);
    });
    it('Mestre: Vertente marcada numa parte selada fica na parte, não no Comum', () => {
        montar({ hierarquia: { poderVertente: 'Elemental' }, poderes: [{ nome: 'Fogo', vertente: 'Elemental' }] }, { isMestre: true });
        expect(partes()).toEqual(['poder', 'infinity', 'singularidade']);
        expect(document.querySelector('[data-parte="poder"]').dataset.parteCapitulos).toBe('poder elemental');
    });
    it('jogador: mesma ficha com o Poder selado vê o Reator sozinho (sem barra de partes)', () => {
        montar({ hierarquia: { poderVertente: 'Elemental' }, poderes: [{ nome: 'Fogo', vertente: 'Elemental' }] });
        expect(partes()).toEqual([]); // uma parte só: sem botões de parte
        expect(document.querySelector('[data-capitulo="elemental"]')).toBeTruthy();
        expect(document.querySelector('[data-capitulo="poder"]')).toBeNull();
    });
    it('jogador sem nada: aviso, sem capítulos', () => {
        montar({ hierarquia: {} });
        expect(screen.getByRole('status').textContent).toMatch(/Nada da Hierarquia da Alma liberado/);
        expect(document.querySelector('[data-capitulo]')).toBeNull();
    });
    it('jogador com algo ensinado por outro vê a Matriz Utilitária', () => {
        montar({ hierarquia: {}, poderes: [{ nome: 'Rasengan', categoria: 'habilidade', ensinadoPor: 'Jiraiya' }] });
        expect(document.querySelector('[data-capitulo="utilitario"]')).toBeTruthy();
        expect(temCapitulo('conceitual')).toBe(false);
    });
    it('Mestre: Comum com vários capítulos vira "Outros capítulos"', () => {
        montar({ hierarquia: { realidadeTecnica: 1 }, combate: { leis: [{ n: 1 }] } }, { isMestre: true });
        const botao = document.querySelector('[data-parte="comum"]');
        expect(botao.dataset.parteCapitulos).toBe('conceitual realidade');
        expect(botao.textContent).toContain('Outros capítulos');
    });
});
