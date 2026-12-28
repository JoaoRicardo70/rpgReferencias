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
import { irParaCapitulo } from './testeNavegacaoFicha';

// QA — Vertentes na Classificação: Stacks por Turno, Leis da Cena, Matriz Utilitária, BlocoVertente e select da Singularidade.

function montar(ficha, { isMestre = false, personagens = {}, meuNome = 'Natsu' } = {}) {
    useStore.setState({ meuNome, minhaFicha: ficha, isMestre, personagens, divisorPoderMesa: 1, avisosAcao: [] });
    return render(<ClassificacaoPanel />);
}
const ficha = () => useStore.getState().minhaFicha;
const remontar = (opts) => { const f = ficha(); cleanup(); return montar(f, opts); };
const digitar = (placeholder, valor) => fireEvent.change(screen.getByPlaceholderText(placeholder), { target: { value: valor } });

beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, personagens: {}, avisosAcao: [] }); });

describe('Stacks por Turno', () => {
    it('jogador sem Acumulativo e sem Stacks: não vê o capítulo', () => {
        montar({ hierarquia: {}, marcadores: [] });
        expect(document.querySelector('[data-capitulo="acumulativo"], [data-parte-capitulos~="acumulativo"]')).toBeNull();
    });
    it('jogador cria: fica "aguardando o Mestre" e pendente; Mestre aprova', () => {
        // O capítulo é do Acumulativo: aparece dentro do Poder liberado com essa Vertente.
        montar({ hierarquia: { poder: true, poderVertente: 'Acumulativo' }, marcadores: [] });
        irParaCapitulo('acumulativo');
        digitar('Nome (Ex: Fúria crescente)', 'Fúria');
        digitar('Bônus por stack (Ex: 8)', '3');
        fireEvent.click(screen.getByText('+ Inscrever'));
        expect(ficha().marcadores).toHaveLength(1);
        expect(ficha().marcadores[0]).toMatchObject({ nome: 'Fúria', alvo: 'acerto', bonus: 3, stacks: 1, aprovado: false, autor: 'Natsu' });
        expect(screen.getByText('aguardando o Mestre')).toBeTruthy();
        expect(screen.queryByLabelText('Aprovar Fúria')).toBeNull();
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();

        remontar({ isMestre: true });
        irParaCapitulo('acumulativo');
        expect(screen.queryByText('aguardando o Mestre')).toBeNull();
        fireEvent.click(screen.getByLabelText('Aprovar Fúria'));
        expect(ficha().marcadores[0]).toMatchObject({ aprovado: true, porTurno: true });
        expect(screen.queryByLabelText('Aprovar Fúria')).toBeNull();
    });
    it('Mestre cria já aprovado', () => {
        montar({ hierarquia: { poderVertente: 'Acumulativo' }, marcadores: [] }, { isMestre: true });
        irParaCapitulo('acumulativo');
        digitar('Nome (Ex: Fúria crescente)', 'Foco');
        digitar('Bônus por stack (Ex: 8)', '2');
        fireEvent.click(screen.getByText('+ Inscrever'));
        expect(ficha().marcadores[0].aprovado).toBe(true);
    });
    it('mostra o ganho por turno com Acumulativo', () => {
        montar({ hierarquia: { poder: true, poderVertente: 'Acumulativo' }, marcadores: [] });
        irParaCapitulo('acumulativo');
        expect(document.querySelector('.stacks-topo').textContent).toContain('+2 (Acumulativo)');
    });
});

describe('Leis da Cena', () => {
    const lei = (extra = {}) => ({ id: 'l1', texto: 'Velha', tipo: 'livre', alcance: 'todos', estado: 'pendente', nivel: 0, ...extra });
    it('jogador sem Vertente Conceitual vê o motivo e não o formulário', () => {
        montar({ hierarquia: {}, combate: { leis: [lei()] } });
        irParaCapitulo('conceitual');
        expect(screen.getByText('Só quem tem a Vertente Conceitual decreta Leis da Cena.')).toBeTruthy();
        expect(screen.queryByText('+ Decretar')).toBeNull();
        expect(screen.getByText('Sem a Vertente Conceitual')).toBeTruthy();
    });
    it('com Vertente decreta (pendente, sem Feed); Mestre aprova e anuncia com o nome da ficha', () => {
        montar({ hierarquia: { poder: true, poderVertente: 'Conceitual' }, combate: {} });
        irParaCapitulo('conceitual');
        digitar('Decrete uma Lei (Ex: Nesta cena, nada pesa para mim)', 'Nada pesa');
        fireEvent.change(screen.getByLabelText('Tipo da Lei'), { target: { value: 'peso' } });
        fireEvent.click(screen.getByText('+ Decretar'));
        expect(ficha().combate.leis).toHaveLength(1);
        expect(ficha().combate.leis[0]).toMatchObject({ texto: 'Nada pesa', tipo: 'peso', estado: 'pendente', nivel: 0, autor: 'Natsu' });
        expect(screen.getByText('aguardando o Mestre')).toBeTruthy();
        expect(sync.enviarParaFeed).not.toHaveBeenCalled();
        // Limite de 1 Lei no Poder: o formulário some e o motivo aparece.
        expect(screen.getByText('Limite de 1 Lei (revogue uma antes).')).toBeTruthy();

        remontar({ isMestre: true });
        irParaCapitulo('conceitual');
        fireEvent.click(screen.getByLabelText('Aprovar a Lei Nada pesa'));
        expect(ficha().combate.leis[0]).toMatchObject({ estado: 'ativa', nivel: 1 });
        expect(sync.enviarParaFeed).toHaveBeenCalledTimes(1);
        const msg = sync.enviarParaFeed.mock.calls[0][0];
        expect(msg.tipo).toBe('sistema');
        expect(msg.texto).toContain('Lei da Cena de Natsu');
        expect(msg.texto).toContain('«Nada pesa»');
        expect(msg.texto).toContain('Lei do Peso');
    });
    it('Mestre não aprova Lei de quem perdeu a Vertente e avisa', () => {
        montar({ hierarquia: {}, combate: { leis: [lei()] } }, { isMestre: true });
        irParaCapitulo('conceitual');
        fireEvent.click(screen.getByLabelText('Aprovar a Lei Velha'));
        expect(ficha().combate.leis[0].estado).toBe('pendente');
        expect(sync.enviarParaFeed).not.toHaveBeenCalled();
        expect(useStore.getState().avisosAcao.map(a => a.texto)).toContain('Sem a Vertente Conceitual, esta Lei não pode ser aprovada.');
    });
    it('revogar Lei ativa anuncia; pendente não', () => {
        montar({ hierarquia: { poder: true, poderVertente: 'Conceitual' }, combate: { leis: [lei({ id: 'a', texto: 'Ativa', estado: 'ativa', nivel: 1 }), lei({ id: 'p', texto: 'Pend' })] } }, { isMestre: true });
        irParaCapitulo('conceitual');
        fireEvent.click(screen.getByLabelText('Revogar a Lei Pend'));
        expect(sync.enviarParaFeed).not.toHaveBeenCalled();
        fireEvent.click(screen.getByLabelText('Revogar a Lei Ativa'));
        expect(sync.enviarParaFeed.mock.calls[0][0].texto).toContain('Revogada a Lei de Natsu');
        expect(ficha().combate.leis).toEqual([]);
    });
});

describe('Matriz Utilitária', () => {
    it('mostra a capacidade do nível e conta só as cópias em efeito', () => {
        montar({ hierarquia: { infinity: true, infinityVertente: 'Utilitario' }, combate: { copias: [
            { id: 'a', nome: 'Sharingan', alvo: 'acerto', valor: 3, estado: 'ativa' },
            { id: 'b', nome: 'Pendente', alvo: 'acerto', valor: 3, estado: 'pendente' },
        ] } });
        irParaCapitulo('utilitario');
        expect(document.querySelector('.singular-numeros').textContent).toContain('Capacidade: 1/4 cópias com efeito');
        expect(screen.getByText('aguardando o Mestre')).toBeTruthy();
    });
    it('jogador registra pendente; Mestre aprova', () => {
        montar({ hierarquia: { poder: true, poderVertente: 'Utilitário' }, combate: {} });
        irParaCapitulo('utilitario');
        expect(document.querySelector('.singular-numeros').textContent).toContain('0/2');
        digitar('Nome do que foi copiado', 'Rasengan');
        fireEvent.change(screen.getByLabelText('Efeito de combate da cópia'), { target: { value: 'acerto' } });
        digitar('Valor (±50)', '5');
        fireEvent.click(screen.getByText('+ Armazenar'));
        expect(ficha().combate.copias[0]).toMatchObject({ nome: 'Rasengan', alvo: 'acerto', valor: 5, estado: 'pendente' });
        remontar({ isMestre: true });
        irParaCapitulo('utilitario');
        fireEvent.click(screen.getByLabelText('Aprovar a cópia Rasengan'));
        expect(ficha().combate.copias[0].estado).toBe('ativa');
        expect(document.querySelector('.singular-numeros').textContent).toContain('1/2');
    });
});

describe('BlocoVertente', () => {
    const infFogo = (nome) => ({ hierarquia: { infinity: true, infinityVertente: 'Elemental', infinityElemento: 'Fogo', infinityNome: nome } });
    it('mostra a influência do nível', () => {
        montar(infFogo('Chama'));
        irParaCapitulo('infinity');
        expect(document.querySelector('.classif-influencia').textContent).toContain('O Domínio de Fogo nunca fica abaixo do nível 6.');
    });
    it('Mestre vê o aviso de unicidade quando outro tem o mesmo Infinity de Fogo', () => {
        montar(infFogo('Chama'), { isMestre: true, personagens: { Natsu: infFogo('Chama'), Rival: infFogo('Outra') } });
        irParaCapitulo('infinity');
        const alerta = screen.getByRole('alert');
        expect(alerta.textContent).toContain('Infinity de Fogo já existe em Rival');
        expect(alerta.textContent).not.toContain('Natsu');
    });
    it('jogador não vê o aviso; sem conflito não há aviso', () => {
        montar(infFogo('Chama'), { personagens: { Rival: infFogo('Outra') } });
        irParaCapitulo('infinity');
        expect(screen.queryByRole('alert')).toBeNull();
        cleanup();
        montar(infFogo('Chama'), { isMestre: true, personagens: { Rival: { hierarquia: { infinity: true, infinityVertente: 'Elemental', infinityElemento: 'Gelo' } } } });
        irParaCapitulo('infinity');
        expect(screen.queryByRole('alert')).toBeNull();
    });
    it('Poder nunca mostra aviso de unicidade', () => {
        const p = { hierarquia: { poder: true, poderVertente: 'Elemental', poderElemento: 'Fogo' } };
        montar(p, { isMestre: true, personagens: { Rival: p } });
        irParaCapitulo('poder');
        expect(screen.queryByRole('alert')).toBeNull();
    });
});

describe('Singularidade: select de Vertente', () => {
    it('Mestre escolhe a Vertente pelo select e salva', () => {
        montar({ hierarquia: { singularidade: '1' } }, { isMestre: true });
        irParaCapitulo('singularidade');
        const sel = screen.getByLabelText('Vertente da Singularidade:');
        expect(sel.tagName).toBe('SELECT');
        expect(Array.from(sel.options).map(o => o.value)).toEqual(['', 'Acumulativo', 'Elemental', 'Conceitual', 'Utilitario']);
        fireEvent.change(sel, { target: { value: 'Conceitual' } });
        expect(ficha().hierarquia.singularidadeVertente).toBe('Conceitual');
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
        expect(document.querySelector('.classif-influencia').textContent).toContain('Até 3 Leis da Cena');
    });
    it('jogador vê o select desabilitado; valor antigo com acento é reconhecido', () => {
        montar({ hierarquia: { singularidade: '2', singularidadeVertente: 'utilitário' } });
        irParaCapitulo('singularidade');
        const sel = screen.getByLabelText('Vertente da Singularidade:');
        expect(sel.disabled).toBe(true);
        expect(sel.value).toBe('Utilitario');
    });
});
