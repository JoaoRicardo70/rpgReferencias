import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent, cleanup } from '@testing-library/react';

vi.mock('../../services/notificacoes', () => ({ notificar: vi.fn(() => Promise.resolve(true)) }));
vi.mock('../../services/falaSexta', () => ({ falar: vi.fn(), estaFalando: vi.fn(() => false) }));
vi.mock('../../services/chamadaSexta', () => ({ lerChamada: vi.fn(() => ({ emChamada: false })) }));

import { ESPERA_FOTO_MS } from '../../hooks/useAvisosSexta';
import useStore from '../../stores/useStore';
import AvisosSextaBalao from './AvisosSextaBalao.jsx';
import AvisosSexta3D from '../mapa/AvisosSexta3D.jsx';
import { notificar } from '../../services/notificacoes';
import { falar, estaFalando } from '../../services/falaSexta';
import { lerChamada } from '../../services/chamadaSexta';
import { definirAvisosFalados, CARENCIA_AVISOS } from '../../core/avisosSexta';
import { salvarConfig } from '../../core/configuracoes';

const ficha = (atual) => ({ vida: { base: 100, atual }, poderes: [] });
const turno = (i) => ({ combateAtivo: true, rodadaAtual: 1, turnoAtualIndex: i, ordem: [{ nome: 'A' }, { nome: 'B' }, { nome: 'Ana' }] });
const ajustar = (p) => { act(() => { useStore.setState(p); }); act(() => { vi.advanceTimersByTime(ESPERA_FOTO_MS); }); };
const passar = (ms = CARENCIA_AVISOS + 100) => act(() => { vi.advanceTimersByTime(ms); });

describe('AvisosSextaBalao', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.clearAllMocks();
        localStorage.clear();
        estaFalando.mockReturnValue(false);
        lerChamada.mockReturnValue({ emChamada: false });
        useStore.setState({ meuNome: 'Ana', mesaId: 'm', isMestre: false, minhaFicha: ficha(100), personagens: {}, feedCombate: [], resumoTurnoMapa: turno(0), abaAtiva: 'aba-Ficha Def', modoNavegacao: 'barra', sextaGavetaAberta: false, sextaPedido: null, modoAusente: false });
    });
    afterEach(() => { cleanup(); vi.useRealTimers(); });

    it('avisa a Vida e o botão abre a conversa com a pergunta', () => {
        render(<AvisosSextaBalao />);
        passar();
        ajustar({ minhaFicha: ficha(20) });
        expect(screen.getByText(/20%/)).toBeTruthy();
        fireEvent.click(screen.getByText('Como estou?'));
        expect(useStore.getState()).toMatchObject({ sextaGavetaAberta: true, sextaPedido: { texto: 'Como estou?' } });
        expect(screen.queryByText(/20%/)).toBeNull();
    });
    it('trocar de personagem não gera aviso, e a carência recomeça', () => {
        render(<AvisosSextaBalao />);
        passar();
        ajustar({ meuNome: 'Bia', minhaFicha: ficha(5) });
        ajustar({ minhaFicha: ficha(1) });
        expect(screen.queryByText(/%/)).toBeNull();
    });
    it('com o 3D à vista quem mostra é ele; fora do Mapa, o balão', () => {
        const Tela = () => <><div data-testid="b"><AvisosSextaBalao /></div><div data-testid="t"><AvisosSexta3D ativo={useStore(s => s.abaAtiva) === 'aba-mapa'} /></div></>;
        ajustar({ abaAtiva: 'aba-mapa' });
        render(<Tela />);
        passar();
        ajustar({ minhaFicha: ficha(20) });
        expect(screen.getByTestId('t').textContent).toMatch(/20%/);
        expect(screen.getByTestId('b').textContent).not.toMatch(/20%/);
        ajustar({ abaAtiva: 'aba-Ficha Def' });
        expect(screen.getByTestId('t').textContent).not.toMatch(/%/);
        ajustar({ minhaFicha: ficha(5) });
        expect(screen.getByTestId('b').textContent).toMatch(/5%/);
        expect(screen.getByTestId('t').textContent).not.toMatch(/%/);
    });
    it('"nada" cala, e religar não solta aviso velho', () => {
        render(<AvisosSextaBalao />);
        passar();
        salvarConfig({ avisosSexta: 'nada' });
        ajustar({ minhaFicha: ficha(20) });
        salvarConfig({ avisosSexta: 'tudo' });
        ajustar({ minhaFicha: ficha(19) });
        expect(screen.queryByText(/%/)).toBeNull();
    });
    it('a vez vira notificação, menos com o modo ausente (que tem a dele)', () => {
        render(<AvisosSextaBalao />);
        passar();
        ajustar({ resumoTurnoMapa: turno(2) });
        expect(notificar).toHaveBeenCalledWith(expect.objectContaining({ titulo: expect.stringContaining('sua vez'), preferencia: 'notificarSexta' }));
        ajustar({ modoAusente: true, resumoTurnoMapa: turno(0) });
        ajustar({ resumoTurnoMapa: { ...turno(2), rodadaAtual: 2 } });
        expect(notificar).toHaveBeenCalledTimes(1);
    });
    it('voz: fala quando ligada, sem cortar uma resposta nem entrar na chamada', () => {
        definirAvisosFalados(true);
        render(<AvisosSextaBalao />);
        passar();
        ajustar({ minhaFicha: ficha(45) });
        expect(falar).toHaveBeenCalledTimes(1);
        expect(falar.mock.calls[0][0]).toMatch(/45%/);
        estaFalando.mockReturnValue(true);
        ajustar({ minhaFicha: ficha(20) });
        estaFalando.mockReturnValue(false);
        lerChamada.mockReturnValue({ emChamada: true });
        ajustar({ minhaFicha: ficha(5) });
        expect(falar).toHaveBeenCalledTimes(1);
    });
    it('a mesa ainda carregando não gera aviso, e a carência conta de quando ela chegou', () => {
        useStore.setState({ esperandoCenario: true });
        render(<AvisosSextaBalao />);
        passar(20000);
        ajustar({ minhaFicha: ficha(20) });
        ajustar({ esperandoCenario: false });
        ajustar({ minhaFicha: ficha(5), resumoTurnoMapa: turno(2) });
        expect(screen.getByRole('status').textContent).toBe('');
        passar();
        ajustar({ resumoTurnoMapa: turno(0) });
        ajustar({ resumoTurnoMapa: { ...turno(2), rodadaAtual: 2 } });
        expect(screen.getByText(/sua vez/i)).toBeTruthy();
        ajustar({ resumoTurnoMapa: { ...turno(0), rodadaAtual: 3 } });
        expect(screen.queryByText(/sua vez/i)).toBeNull();
    });
    it('a ficha de verdade chegando atrasada não vira aviso', () => {
        useStore.setState({ fichaDono: '' });
        render(<AvisosSextaBalao />);
        passar(5000);
        ajustar({ minhaFicha: ficha(0), fichaDono: 'Ana' });
        expect(screen.getByRole('status').textContent).toBe('');
        passar();
        ajustar({ minhaFicha: ficha(60) });
        ajustar({ minhaFicha: ficha(20) });
        expect(screen.getByText(/20%/)).toBeTruthy();
    });
});
