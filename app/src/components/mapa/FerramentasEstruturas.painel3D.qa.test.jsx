import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import useStore from '../../stores/useStore';
import { PainelEstruturas3D, pedidosParaOMestre } from './FerramentasEstruturas';
import { VALIDADE_PEDIDO_MS } from './useArremessoAutomatico';

vi.mock('../../services/firebase-sync', async (original) => ({ ...(await original()), salvarCaminhosDoCenario: vi.fn(() => Promise.resolve(true)) }));
const ctxMock = { valor: null };
vi.mock('./MapaFormContext', () => ({ MAP_SIZE: 8, urlSeguraParaCss: () => '', useMapaForm: () => ctxMock.valor }));

const AGORA = 1_700_000_000_000;
const ped = (id, extra = {}) => ({ id, atacante: 'A', alvo: 'B', casas: 3, cenaId: 'c1', criadoEm: AGORA - 1000, auto: true, ...extra });
const cen = (pedidos, extra = {}) => ({ empurroes: Object.fromEntries(pedidos.map(p => [p.id, p])), ...extra });
const ids = (l) => l.map(p => p.id).sort();

describe('pedidosParaOMestre', () => {
    it('automatico desligado: todos os pendentes da cena', () => {
        const c = cen([ped('a'), ped('b', { auto: false }), ped('o', { cenaId: 'c2' })], { arremessoManual: true });
        expect(ids(pedidosParaOMestre(c, 'c1', AGORA))).toEqual(['a', 'b']);
    });
    it('automatico ligado: esconde os automaticos recentes', () => {
        expect(pedidosParaOMestre(cen([ped('a')]), 'c1', AGORA)).toEqual([]);
    });
    it('automatico ligado: mostra manual, nao-auto e expirado', () => {
        const c = cen([
            ped('manual', { manual: true }),
            ped('naoauto', { auto: false }),
            ped('velho', { criadoEm: AGORA - VALIDADE_PEDIDO_MS - 1 }),
            ped('limite', { criadoEm: AGORA - VALIDADE_PEDIDO_MS }),
            ped('recente'),
        ]);
        expect(ids(pedidosParaOMestre(c, 'c1', AGORA))).toEqual(['manual', 'naoauto', 'velho']);
    });
    it('reserva abandonada (executor sem tentativa ha mais de 30s) volta para o Mestre', () => {
        const c = cen([
            ped('aband', { executor: 'X', criadoEm: AGORA - 31000 }),
            ped('fresca', { executor: 'X', criadoEm: AGORA - 29000 }),
            ped('tentou', { executor: 'X', tentativa: 1, criadoEm: AGORA - 31000 }),
        ]);
        expect(ids(pedidosParaOMestre(c, 'c1', AGORA))).toEqual(['aband']);
    });
    it('cenario vazio ou nulo', () => {
        expect(pedidosParaOMestre(null, 'c1', AGORA)).toEqual([]);
        expect(pedidosParaOMestre({}, 'c1', AGORA)).toEqual([]);
    });
    it('sem agora usa Date.now', () => {
        expect(pedidosParaOMestre(cen([ped('a', { criadoEm: Date.now() })]), 'c1')).toEqual([]);
        expect(pedidosParaOMestre(cen([ped('a', { criadoEm: Date.now() - VALIDADE_PEDIDO_MS - 5000 })]), 'c1')).toHaveLength(1);
    });
});

describe('PainelEstruturas3D', () => {
    const montar = (isMestre = true) => {
        ctxMock.valor = { isMestre, modo3D: true, cenaRenderId: 'c1', cenaAtual: { escala: 1.5 }, jogadores: {}, cenario: {}, inspecao: null };
        return render(<PainelEstruturas3D />);
    };
    beforeEach(() => { act(() => { useStore.setState({ isMestre: true, mesaId: 'm', ferramentaMapa: null, registroArremessos: [], cenario: { ativa: 'c1' } }); }); });
    afterEach(() => { cleanup(); act(() => { useStore.setState({ ferramentaMapa: null }); }); });

    it('nao-Mestre nao renderiza', () => {
        const { container } = montar(false);
        expect(container.innerHTML).toBe('');
    });
    it('Mestre ve automatico, arremessos, agarrao e o aviso do 2D', () => {
        montar();
        expect(screen.getByRole('button', { name: /Automático/ })).toBeTruthy();
        expect(screen.getByRole('button', { name: /Arremessos/ }).getAttribute('aria-pressed')).toBe('false');
        expect(screen.getByRole('button', { name: /Agarrão/ }).getAttribute('aria-pressed')).toBe('false');
        expect(screen.getByText(/no mapa 2D/)).toBeTruthy();
    });
    it('alterna Registro via setFerramentaMapa', () => {
        montar();
        fireEvent.click(screen.getByRole('button', { name: /Arremessos/ }));
        expect(useStore.getState().ferramentaMapa).toEqual({ tipo: 'registro', cenaId: 'c1' });
        expect(screen.getByRole('button', { name: /Arremessos/ }).getAttribute('aria-pressed')).toBe('true');
        expect(screen.getByRole('region', { name: 'Registro de arremessos' })).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: /Arremessos/ }));
        expect(useStore.getState().ferramentaMapa).toBeNull();
    });
    it('alterna Agarrao e troca de Registro para Agarrao', () => {
        montar();
        fireEvent.click(screen.getByRole('button', { name: /Arremessos/ }));
        fireEvent.click(screen.getByRole('button', { name: /Agarrão/ }));
        expect(useStore.getState().ferramentaMapa.tipo).toBe('agarrao');
        expect(screen.getByRole('button', { name: /Agarrão/ }).getAttribute('aria-pressed')).toBe('true');
        expect(screen.getByRole('button', { name: /Arremessos/ }).getAttribute('aria-pressed')).toBe('false');
    });
    it('desmontar fecha registro', () => {
        const { unmount } = montar();
        fireEvent.click(screen.getByRole('button', { name: /Arremessos/ }));
        unmount();
        expect(useStore.getState().ferramentaMapa).toBeNull();
    });
    it('desmontar fecha agarrao', () => {
        const { unmount } = montar();
        fireEvent.click(screen.getByRole('button', { name: /Agarrão/ }));
        unmount();
        expect(useStore.getState().ferramentaMapa).toBeNull();
    });
    it('desmontar NAO fecha obstaculos (nem arremesso)', () => {
        for (const tipo of ['obstaculos', 'arremesso']) {
            act(() => { useStore.setState({ ferramentaMapa: { tipo, cenaId: 'c1' } }); });
            const { unmount } = montar();
            unmount();
            expect(useStore.getState().ferramentaMapa).toEqual({ tipo, cenaId: 'c1' });
        }
    });
    it('com obstaculos aberto no 2D nenhum painel de grade aparece e nenhum botao fica pressionado', () => {
        act(() => { useStore.setState({ ferramentaMapa: { tipo: 'obstaculos', cenaId: 'c1' } }); });
        montar();
        expect(screen.getByRole('button', { name: /Arremessos/ }).getAttribute('aria-pressed')).toBe('false');
        expect(screen.getByRole('button', { name: /Agarrão/ }).getAttribute('aria-pressed')).toBe('false');
    });
});
