import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const h = vi.hoisted(() => ({ ctx: null, pedidos: [], notificar: vi.fn() }));
vi.mock('./MapaFormContext', () => ({ useMapaForm: () => h.ctx }));
vi.mock('../../services/escolhaDefesa', () => ({ pedidosVisiveis: () => h.pedidos }));
vi.mock('../../services/notificacoes', () => ({ notificar: (...a) => h.notificar(...a), fecharNotificacoes: vi.fn() }));

import AvisosDeAusente from './AvisosDeAusente';
import useStore from '../../stores/useStore';

const ctx = (nome, extra = {}) => ({ jogadorDaVez: { nome }, ordemIniciativa: [{ nome: 'Natsu' }, { nome: 'Joao' }, { nome: 'Natsu' }], combateAtivo: true, rodadaAtual: 1, turnoAtualIndex: 0, nomeMovimento: 'natsu', ...extra });
const titulos = () => h.notificar.mock.calls.map(c => c[0].titulo);

beforeEach(() => {
    vi.useFakeTimers();
    h.notificar.mockReset(); h.pedidos = []; h.ctx = ctx('Natsu');
    useStore.setState({ modoAusente: true, meuNome: 'natsu', isMestre: false, personagens: {}, feedCombate: [], personaIAEscolhida: 'sexta' });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('AvisosDeAusente: lacunas', () => {
    it('o Mestre reordenar a iniciativa no meio do turno (mesma rodada, outra posição) não repete o aviso', () => {
        const { rerender } = render(<AvisosDeAusente />);
        h.ctx = ctx('Natsu', { turnoAtualIndex: 2 });
        rerender(<AvisosDeAusente />);
        expect(h.notificar).toHaveBeenCalledTimes(1);
    });
    it('um ataque em dois NPCs gera dois avisos para o Mestre, com tags próprias', () => {
        useStore.setState({ isMestre: true, meuNome: 'mestre', personagens: { Goblin: { isNPC: true }, Orc: { isNPC: true } } });
        h.ctx = null;
        h.pedidos = [{ id: 'g1', atacante: 'Joao', alvos: ['Goblin', 'Orc'], escolhas: {} }];
        render(<AvisosDeAusente />);
        expect(titulos()).toEqual(['🛡️ Joao atacou Goblin!', '🛡️ Joao atacou Orc!']);
        expect(h.notificar.mock.calls.map(c => c[0].tag)).toEqual(['rpg-defesa-g1|Goblin', 'rpg-defesa-g1|Orc']);
    });
    it('o Mestre movendo um token de NPC é avisado na vez dele', () => {
        useStore.setState({ isMestre: true, meuNome: 'mestre' });
        h.ctx = ctx('Goblin', { nomeMovimento: 'Goblin' });
        render(<AvisosDeAusente />);
        expect(titulos()).toEqual(['⚔️ Vez de Goblin']);
    });
    it('um combate novo (mesma rodada, posição e nome do anterior) avisa de novo', () => {
        const { rerender } = render(<AvisosDeAusente />);
        h.ctx = ctx('Natsu', { combateAtivo: false, rodadaAtual: 0 });
        rerender(<AvisosDeAusente />);
        h.ctx = ctx('Natsu');
        rerender(<AvisosDeAusente />);
        expect(h.notificar).toHaveBeenCalledTimes(2);
    });
    it('trocar quem avisa no meio da vez não perde o lembrete', () => {
        useStore.setState({ isMestre: true });
        render(<AvisosDeAusente />);
        act(() => { useStore.setState({ personaIAEscolhida: 'bb' }); });
        act(() => { vi.advanceTimersByTime(10 * 60 * 1000); });
        expect(h.notificar).toHaveBeenCalledTimes(2);
    });
});
