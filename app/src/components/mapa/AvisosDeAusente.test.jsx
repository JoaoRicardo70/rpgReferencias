import React, { StrictMode } from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const h = vi.hoisted(() => ({ ctx: null, pedidos: [], notificar: vi.fn(), fechar: vi.fn() }));
vi.mock('./MapaFormContext', () => ({ useMapaForm: () => h.ctx }));
vi.mock('../../services/escolhaDefesa', () => ({ pedidosVisiveis: () => h.pedidos }));
vi.mock('../../services/notificacoes', () => ({ notificar: (...a) => h.notificar(...a), fecharNotificacoes: (...a) => h.fechar(...a) }));

import AvisosDeAusente from './AvisosDeAusente';
import useStore from '../../stores/useStore';
import { LEMBRETE_AUSENTE_MS, URL_VOLTEI } from '../../core/modoAusente';

const ctxDaVez = (nome, extra = {}) => ({ jogadorDaVez: { nome }, ordemIniciativa: [{ nome: 'Natsu' }, { nome: 'Joao' }, { nome: 'Goblin' }], combateAtivo: true, rodadaAtual: 1, turnoAtualIndex: 0, nomeMovimento: 'natsu', ...extra });

beforeEach(() => {
    vi.useFakeTimers();
    h.notificar.mockReset(); h.fechar.mockReset(); h.pedidos = []; h.ctx = ctxDaVez('Joao');
    useStore.setState({ modoAusente: true, meuNome: 'natsu', isMestre: false, personagens: { Goblin: { isNPC: true } }, feedCombate: [], personaIAEscolhida: 'sexta' });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('🚶 AvisosDeAusente', () => {
    it('avisa uma vez quando a vez chega em mim, com vibração e o "voltei" no toque', () => {
        const { rerender } = render(<AvisosDeAusente />);
        expect(h.notificar).not.toHaveBeenCalled();
        h.ctx = ctxDaVez('Natsu', { turnoAtualIndex: 1 });
        rerender(<AvisosDeAusente />);
        expect(h.notificar).toHaveBeenCalledTimes(1);
        const op = h.notificar.mock.calls[0][0];
        expect(op).toMatchObject({ titulo: '⚔️ Sua vez, natsu!', forcar: true, url: URL_VOLTEI, tag: 'rpg-vez' });
        expect(Array.isArray(op.vibrar)).toBe(true);
        rerender(<AvisosDeAusente />);
        expect(h.notificar).toHaveBeenCalledTimes(1);
    });
    it('lembra uma vez se a vez continuar minha; não lembra se a vez passou', () => {
        h.ctx = ctxDaVez('Natsu');
        const { rerender } = render(<AvisosDeAusente />);
        act(() => { vi.advanceTimersByTime(LEMBRETE_AUSENTE_MS); });
        expect(h.notificar).toHaveBeenCalledTimes(2);
        expect(h.notificar.mock.calls[1][0].titulo).toBe('⏳ Ainda é a sua vez');
        h.ctx = ctxDaVez('Natsu', { rodadaAtual: 2 });
        rerender(<AvisosDeAusente />);
        expect(h.notificar).toHaveBeenCalledTimes(3);
        h.ctx = ctxDaVez('Joao', { rodadaAtual: 2, turnoAtualIndex: 1 });
        rerender(<AvisosDeAusente />);
        act(() => { vi.advanceTimersByTime(LEMBRETE_AUSENTE_MS * 2); });
        expect(h.notificar).toHaveBeenCalledTimes(3);
    });
    it('com o modo ausente desligado, ou sem combate, nada de aviso', () => {
        useStore.setState({ modoAusente: false });
        h.ctx = ctxDaVez('Natsu');
        const { rerender } = render(<AvisosDeAusente />);
        expect(h.notificar).not.toHaveBeenCalled();
        useStore.setState({ modoAusente: true });
        h.ctx = ctxDaVez('Natsu', { combateAtivo: false, turnoAtualIndex: 3 });
        rerender(<AvisosDeAusente />);
        expect(h.notificar).not.toHaveBeenCalled();
        h.ctx = null;
        rerender(<AvisosDeAusente />);
        expect(h.notificar).not.toHaveBeenCalled();
    });
    it('desligar o modo ausente cancela o lembrete', () => {
        h.ctx = ctxDaVez('Natsu');
        render(<AvisosDeAusente />);
        act(() => { useStore.setState({ modoAusente: false }); });
        act(() => { vi.advanceTimersByTime(LEMBRETE_AUSENTE_MS); });
        expect(h.notificar).toHaveBeenCalledTimes(1);
    });
    it('o Mestre é avisado na vez de um NPC, na voz da BB se escolheu a BB', () => {
        useStore.setState({ isMestre: true, meuNome: 'mestre', personaIAEscolhida: 'bb' });
        h.ctx = ctxDaVez('Goblin', { nomeMovimento: 'mestre' });
        render(<AvisosDeAusente />);
        expect(h.notificar.mock.calls[0][0].titulo).toBe('⚔️ Vez de Goblin');
        expect(h.notificar.mock.calls[0][0].corpo).toContain('~');
    });
    it('avisa cada ataque esperando a minha defesa uma vez só', () => {
        const { rerender } = render(<AvisosDeAusente />);
        h.pedidos = [{ id: 'g1', atacante: 'Goblin', alvos: ['Natsu'], escolhas: {} }];
        act(() => { useStore.setState({ feedCombate: [{ ts: 1 }] }); });
        rerender(<AvisosDeAusente />);
        expect(h.notificar).toHaveBeenCalledTimes(1);
        expect(h.notificar.mock.calls[0][0].titulo).toBe('🛡️ Goblin te atacou!');
        act(() => { useStore.setState({ feedCombate: [{ ts: 1 }, { ts: 2 }] }); });
        expect(h.notificar).toHaveBeenCalledTimes(1);
    });
    it('um combate novo (outro início) na mesma rodada e posição avisa de novo', () => {
        h.ctx = ctxDaVez('Natsu', { cenaRenderId: 'c1', cenario: { combates: { c1: { ativo: true, rodada: 1, iniciadoEm: 100 } } } });
        const { rerender } = render(<AvisosDeAusente />);
        expect(h.notificar).toHaveBeenCalledTimes(1);
        h.ctx = ctxDaVez('Natsu', { cenaRenderId: 'c1', cenario: { combates: { c1: { ativo: true, rodada: 1, iniciadoEm: 999 } } } });
        rerender(<AvisosDeAusente />);
        expect(h.notificar).toHaveBeenCalledTimes(2);
    });
    it('trocar a persona no meio do turno não repete o aviso nem perde o lembrete (que já sai na voz nova)', () => {
        h.ctx = ctxDaVez('Natsu');
        useStore.setState({ isMestre: true, personaIAEscolhida: 'sexta' });
        const { rerender } = render(<AvisosDeAusente />);
        act(() => { useStore.setState({ personaIAEscolhida: 'bb' }); });
        rerender(<AvisosDeAusente />);
        expect(h.notificar).toHaveBeenCalledTimes(1);
        act(() => { vi.advanceTimersByTime(LEMBRETE_AUSENTE_MS); });
        expect(h.notificar).toHaveBeenCalledTimes(2);
        expect(h.notificar.mock.calls[1][0].corpo).toContain('~');
    });
    it('no StrictMode (efeitos rodam duas vezes) avisa uma vez e lembra uma vez', () => {
        h.ctx = ctxDaVez('Natsu');
        render(<StrictMode><AvisosDeAusente /></StrictMode>);
        expect(h.notificar).toHaveBeenCalledTimes(1);
        act(() => { vi.advanceTimersByTime(LEMBRETE_AUSENTE_MS); });
        expect(h.notificar).toHaveBeenCalledTimes(2);
    });
    it('desligar e religar no mesmo turno avisa de novo (a pessoa saiu de novo)', () => {
        h.ctx = ctxDaVez('Natsu');
        render(<AvisosDeAusente />);
        act(() => { useStore.setState({ modoAusente: false }); });
        act(() => { useStore.setState({ modoAusente: true }); });
        expect(h.notificar).toHaveBeenCalledTimes(2);
    });
    it('o "Sua vez" sai da tela do aparelho quando a vez passa ou quando você volta', () => {
        h.ctx = ctxDaVez('Natsu');
        const { rerender } = render(<AvisosDeAusente />);
        expect(h.fechar).not.toHaveBeenCalled();
        h.ctx = ctxDaVez('Joao', { turnoAtualIndex: 1 });
        rerender(<AvisosDeAusente />);
        expect(h.fechar).toHaveBeenCalledWith('rpg-vez');
        h.fechar.mockReset();
        h.ctx = ctxDaVez('Natsu', { rodadaAtual: 2 });
        rerender(<AvisosDeAusente />);
        act(() => { useStore.setState({ modoAusente: false }); });
        expect(h.fechar).toHaveBeenCalledWith('rpg-vez');
    });
    it('o aviso de defesa sai quando você já se defendeu, e volta se o ataque esperar de novo', () => {
        h.pedidos = [{ id: 'g1', atacante: 'Goblin', alvos: ['Natsu'], escolhas: {} }];
        render(<AvisosDeAusente />);
        expect(h.notificar).toHaveBeenCalledTimes(1);
        h.pedidos = [{ id: 'g1', atacante: 'Goblin', alvos: ['Natsu'], escolhas: { Natsu: 'esquiva' } }];
        act(() => { useStore.setState({ feedCombate: [{ ts: 3 }] }); });
        expect(h.fechar).toHaveBeenCalledWith('rpg-defesa-g1|Natsu');
        h.pedidos = [{ id: 'g1', atacante: 'Goblin', alvos: ['Natsu'], escolhas: {} }];
        act(() => { useStore.setState({ feedCombate: [{ ts: 4 }] }); });
        expect(h.notificar).toHaveBeenCalledTimes(2);
    });
});
