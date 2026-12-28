import React from 'react';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()), salvarCamposPersonagem: vi.fn(), enviarParaFeed: vi.fn(),
}));

import useStore from '../../stores/useStore';
import * as sync from '../../services/firebase-sync';
import ClassificacaoPanel from './ClassificacaoPanel';
import { irParaCapitulo } from './testeNavegacaoFicha';

// QA — página "Manipulação de Realidade" da Classificação.

const PERSONAGENS = {
    Natsu: { hierarquia: {} },
    Zed: { hierarquia: { realidadeAutoridade: 'filho', realidadeTecnica: 1 } },
    Ana: { hierarquia: {} },
    Chefe: { isNPC: true, hierarquia: { realidadeAutoridade: 'divindade', realidadeTecnica: 4 } },
    Servo: { bio: { mesa: 'npc' }, hierarquia: {} },
    Lixo: null,
};

function montar(ficha, { isMestre = false, personagens = PERSONAGENS } = {}) {
    useStore.setState({ meuNome: 'Natsu', minhaFicha: ficha, isMestre, personagens, divisorPoderMesa: 1, avisosAcao: [] });
    const r = render(<ClassificacaoPanel />);
    return r;
}
const abrir = (ficha, opts) => { montar(ficha, opts); irParaCapitulo('realidade'); };
const ficha = () => useStore.getState().minhaFicha;
const tecnica = () => screen.getByLabelText('Técnica:');
const autoridade = () => screen.getByLabelText('Autoridade:');
const opcoesConfronto = () => Array.from(screen.getByLabelText('Confrontar com').options).map(o => o.value).filter(Boolean);
const degrauAtual = () => {
    const itens = within(screen.getByRole('list', { name: 'Escada de Autoridade' })).getAllByRole('listitem');
    expect(itens).toHaveLength(4);
    const atuais = itens.filter(li => li.getAttribute('aria-current') === 'true');
    expect(atuais).toHaveLength(1);
    expect(atuais[0].className).toContain('realidade-degrau--atual');
    return atuais[0].querySelector('strong').textContent;
};

beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, personagens: {}, avisosAcao: [] }); });

describe('visibilidade', () => {
    it('jogador que não manipula não tem a aba', () => {
        montar({ hierarquia: {} });
        const parte = document.querySelector('[data-parte="comum"]');
        if (parte) fireEvent.click(parte); // com uma parte só, pode não haver botão de parte
        expect(screen.queryByText('🌀 Manipulação de Realidade')).toBeNull();
        expect(document.querySelector('[data-capitulo="realidade"]')).toBeNull();
        expect(document.querySelector('[data-parte-capitulos~="realidade"]')).toBeNull();
    });
    it('jogador que manipula vê, com os selects desabilitados e sem gravar', () => {
        abrir({ hierarquia: { realidadeTecnica: 2, realidadeAutoridade: 'filho' } });
        expect(tecnica().disabled).toBe(true);
        expect(autoridade().disabled).toBe(true);
        expect(tecnica().value).toBe('2');
        expect(autoridade().value).toBe('filho');
        expect(screen.getByText(/até 1 minuto/)).toBeTruthy();
        expect(degrauAtual()).toBe('Filho da Realidade');
        fireEvent.change(tecnica(), { target: { value: '4' } });
        fireEvent.change(autoridade(), { target: { value: 'divindade' } });
        expect(ficha().hierarquia).toEqual({ realidadeTecnica: 2, realidadeAutoridade: 'filho' });
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('Grau 0 sem marcação: automática A Singularidade', () => {
        abrir({ hierarquia: { singularidade: '0' } });
        expect(autoridade().value).toBe('');
        expect(autoridade().options[0].textContent).toBe('Automática (A Singularidade)');
        expect(degrauAtual()).toBe('A Singularidade');
    });
    it('id inválido gravado cai no padrão', () => {
        abrir({ hierarquia: { realidadeAutoridade: 'toString', realidadeTecnica: 1 } }, { isMestre: true });
        expect(degrauAtual()).toBe('Comum');
    });
});

describe('Mestre marca', () => {
    it('ficha sem Realidade: o capítulo some até o Mestre marcar nos Selos', () => {
        montar({}, { isMestre: true });
        expect(document.querySelector('[data-capitulo="realidade"], [data-parte-capitulos~="realidade"]')).toBeNull();
        fireEvent.change(screen.getByLabelText('Técnica de Realidade (Selos)'), { target: { value: '1' } });
        expect(ficha().hierarquia.realidadeTecnica).toBe(1);
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
        irParaCapitulo('realidade');
        expect(tecnica().value).toBe('1');
    });
    it('a Autoridade marcada nos Selos também abre o capítulo', () => {
        montar({}, { isMestre: true });
        fireEvent.change(screen.getByLabelText('Autoridade de Realidade (Selos)'), { target: { value: 'filho' } });
        expect(ficha().hierarquia.realidadeAutoridade).toBe('filho');
        irParaCapitulo('realidade');
        expect(degrauAtual()).toBe('Filho da Realidade');
    });
    it('jogador não vê os controles de Realidade dos Selos', () => {
        montar({ hierarquia: { realidadeTecnica: 1 } });
        expect(screen.queryByLabelText('Técnica de Realidade (Selos)')).toBeNull();
    });
    it('grava Técnica (número) e Autoridade, salva, atualiza escada e dica', () => {
        abrir({ hierarquia: { realidadeTecnica: 1 } }, { isMestre: true });
        expect(tecnica().disabled).toBe(false);
        expect(autoridade().disabled).toBe(false);
        expect(degrauAtual()).toBe('Comum');
        fireEvent.change(tecnica(), { target: { value: '3' } });
        expect(ficha().hierarquia.realidadeTecnica).toBe(3);
        expect(screen.getByText(/cena inteira/)).toBeTruthy();
        fireEvent.change(autoridade(), { target: { value: 'divindade' } });
        expect(ficha().hierarquia.realidadeAutoridade).toBe('divindade');
        expect(autoridade().value).toBe('divindade');
        expect(degrauAtual()).toBe('Divindade');
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
        fireEvent.change(autoridade(), { target: { value: '' } });
        expect(ficha().hierarquia.realidadeAutoridade).toBe('');
        expect(degrauAtual()).toBe('Comum');
    });
    it('a opção Automática mostra o padrão mesmo com marcação', () => {
        abrir({ hierarquia: { singularidade: '0', realidadeAutoridade: 'comum', realidadeTecnica: 1 } }, { isMestre: true });
        expect(autoridade().options[0].textContent).toBe('Automática (A Singularidade)');
        expect(degrauAtual()).toBe('Comum');
    });
});

describe('Confronto', () => {
    it('jogador não vê NPCs, a si mesmo nem entradas vazias; lista ordenada', () => {
        abrir({ hierarquia: { realidadeTecnica: 1 } });
        expect(opcoesConfronto()).toEqual(['Ana', 'Zed']);
        expect(screen.queryByRole('status')).toBeNull();
    });
    it('Mestre vê os NPCs', () => {
        abrir({ hierarquia: { realidadeTecnica: 1 } }, { isMestre: true });
        expect(opcoesConfronto()).toEqual(['Ana', 'Chefe', 'Servo', 'Zed']);
    });
    it('mostra vencedor por autoridade, por técnica e disputa; limpar esconde', () => {
        abrir({ hierarquia: { realidadeTecnica: 2 } });
        const sel = screen.getByLabelText('Confrontar com');
        fireEvent.change(sel, { target: { value: 'Zed' } });
        expect(screen.getByRole('status').textContent).toBe('Zed prevalece: Filho da Realidade está acima de Comum.');
        expect(screen.getByRole('status').className).toContain('realidade-resultado--b');
        fireEvent.change(sel, { target: { value: 'Ana' } });
        expect(screen.getByRole('status').textContent).toBe('Natsu prevalece: mesma Autoridade, Técnica Intermediária contra Nenhuma.');
        fireEvent.change(sel, { target: { value: '' } });
        expect(screen.queryByRole('status')).toBeNull();
    });
    it('empate vai para a Disputa', () => {
        abrir({ hierarquia: { realidadeTecnica: 1 } }, { isMestre: true, personagens: { ...PERSONAGENS, Ana: { hierarquia: { realidadeTecnica: 1 } } } });
        fireEvent.change(screen.getByLabelText('Confrontar com'), { target: { value: 'Ana' } });
        expect(screen.getByRole('status').textContent).toMatch(/Disputa de Poder/);
        expect(screen.getByRole('status').className).toContain('realidade-resultado--disputa');
    });
    it('sem personagens não quebra', () => {
        abrir({ hierarquia: { realidadeTecnica: 1 } }, { isMestre: true, personagens: null });
        expect(opcoesConfronto()).toEqual([]);
    });
});
