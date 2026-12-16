import React from 'react';
import { render, renderHook, cleanup, act, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({ ctx: null, nomeNaTela: (n) => n }));
vi.mock('./MapaFormContext', () => ({ useMapaForm: () => h.ctx }));
vi.mock('../shared/useCegueira', () => ({ useNomeNaTela: () => h.nomeNaTela }));
vi.mock('../../services/ilusoes', () => ({ anunciarGolpeNoClone: vi.fn() }));

import useStore from '../../stores/useStore';
import { anunciarGolpeNoClone } from '../../services/ilusoes';
import { MARCA_FANTASMA } from '../../core/ilusoes';
import { useMirarNoMapa, useNomeDoAlvoMirado, AlvoDaMira3D, EVENTO_MIRA_BLOQUEADA } from './MiraNoMapa3D';

const jogador = (iniciativa = 0) => ({ iniciativa });
const npc = () => ({ isNPC: true });
const ctxBase = (extra = {}) => ({ meuNome: 'Alice', jogadores: {}, minhaFicha: jogador(0), isMestre: false, nomeMovimento: 'Alice', ...extra });
const reset = (extra = {}) => act(() => { useStore.setState({ alvoSelecionado: null, miradoFantasma: null, personagens: {}, cenario: { ilusoes: {} }, ...extra }); });

beforeEach(() => { h.ctx = ctxBase(); h.nomeNaTela = (n) => n; vi.clearAllMocks(); reset(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('useMirarNoMapa', () => {
    it('mira no personagem clicado (NPC) e clicar de novo solta', () => {
        h.ctx = ctxBase({ jogadores: { Goblin: npc() } });
        const { result } = renderHook(() => useMirarNoMapa());
        let d;
        act(() => { d = result.current('Goblin'); });
        expect(d.acao).toBe('mirar');
        expect(useStore.getState().alvoSelecionado).toBe('pj:Goblin');
        act(() => { d = result.current('Goblin'); });
        expect(d.acao).toBe('soltar');
        expect(useStore.getState().alvoSelecionado).toBeNull();
    });
    it('acha a ficha em personagens quando não está em jogadores', () => {
        reset({ personagens: { Orc: npc() } });
        const { result } = renderHook(() => useMirarNoMapa());
        act(() => { result.current('Orc'); });
        expect(useStore.getState().alvoSelecionado).toBe('pj:Orc');
    });
    it('não mira em si mesmo nem no NPC que o Mestre atua', () => {
        h.ctx = ctxBase({ meuNome: 'Mestre', isMestre: true, nomeMovimento: 'Orc', jogadores: { Orc: npc(), Mestre: {} } });
        const { result } = renderHook(() => useMirarNoMapa());
        let d1, d2;
        act(() => { d1 = result.current('Mestre'); d2 = result.current('Orc'); });
        expect(d1.acao).toBe('nada'); expect(d2.acao).toBe('nada');
        expect(useStore.getState().alvoSelecionado).toBeNull();
    });
    it('sem nome ou sem contexto devolve null e nada muda', () => {
        const { result } = renderHook(() => useMirarNoMapa());
        expect(result.current('')).toBeNull();
        h.ctx = null;
        const r2 = renderHook(() => useMirarNoMapa());
        expect(r2.result.current('Bruno')).toBeNull();
        expect(useStore.getState().alvoSelecionado).toBeNull();
    });
    it('PvP bloqueado: dispara o evento com o motivo e não define alvo', () => {
        h.ctx = ctxBase({ jogadores: { Bruno: jogador(0) } });
        const ouvinte = vi.fn();
        window.addEventListener(EVENTO_MIRA_BLOQUEADA, ouvinte);
        const { result } = renderHook(() => useMirarNoMapa());
        let d;
        act(() => { d = result.current('Bruno'); });
        window.removeEventListener(EVENTO_MIRA_BLOQUEADA, ouvinte);
        expect(d.acao).toBe('bloqueado');
        expect(ouvinte).toHaveBeenCalledTimes(1);
        expect(ouvinte.mock.calls[0][0].detail.motivo).toMatch(/combate/);
        expect(useStore.getState().alvoSelecionado).toBeNull();
    });
    it('PvP liberado quando os dois estão em combate', () => {
        h.ctx = ctxBase({ minhaFicha: jogador(5), jogadores: { Bruno: jogador(9) } });
        const { result } = renderHook(() => useMirarNoMapa());
        act(() => { result.current('Bruno'); });
        expect(useStore.getState().alvoSelecionado).toBe('pj:Bruno');
    });
    it('figura falsa: mira (setMiradoFantasma + limpa alvo + avisa o Mestre) e solta ao clicar de novo', () => {
        const fantasma = `Sombra${MARCA_FANTASMA}`;
        h.ctx = ctxBase({ minhaFicha: jogador(5), jogadores: { [fantasma]: jogador(9) } }); // PvP liberado: os dois em combate
        reset({ alvoSelecionado: 'pj:Goblin' });
        const { result } = renderHook(() => useMirarNoMapa());
        act(() => { result.current(fantasma); });
        expect(useStore.getState().miradoFantasma).toBe(fantasma);
        expect(useStore.getState().alvoSelecionado).toBeNull();
        expect(anunciarGolpeNoClone).toHaveBeenCalledWith({ atacante: 'Alice', idFantasma: fantasma });
        vi.mocked(anunciarGolpeNoClone).mockClear();
        act(() => { result.current(fantasma); });
        expect(useStore.getState().miradoFantasma).toBeNull();
        expect(anunciarGolpeNoClone).not.toHaveBeenCalled();
    });
    it('mirar um personagem real limpa a figura falsa mirada', () => {
        h.ctx = ctxBase({ jogadores: { Goblin: npc() } });
        reset({ miradoFantasma: `Sombra${MARCA_FANTASMA}` });
        const { result } = renderHook(() => useMirarNoMapa());
        act(() => { result.current('Goblin'); });
        expect(useStore.getState().miradoFantasma).toBeNull();
        expect(anunciarGolpeNoClone).not.toHaveBeenCalled();
    });
});

describe('useNomeDoAlvoMirado', () => {
    it('reflete alvoSelecionado, fantasma e nada', () => {
        const { result } = renderHook(() => useNomeDoAlvoMirado());
        expect(result.current).toBeNull();
        act(() => { useStore.setState({ alvoSelecionado: 'pj:Goblin' }); });
        expect(result.current).toBe('Goblin');
        act(() => { useStore.setState({ alvoSelecionado: null, miradoFantasma: 'Eco' }); });
        expect(result.current).toBe('Eco');
    });
});

describe('AlvoDaMira3D', () => {
    it('sem alvo mostra a dica', () => {
        render(<AlvoDaMira3D />);
        expect(screen.getByText(/Clique num personagem para mirar/)).toBeTruthy();
    });
    it('mostra o nome do alvo (passado por useNomeNaTela)', () => {
        h.nomeNaTela = (n) => `«${n}»`;
        reset({ alvoSelecionado: 'pj:Goblin' });
        render(<AlvoDaMira3D />);
        expect(screen.getByText('«Goblin»')).toBeTruthy();
    });
    it('cego: aparece "vulto"', () => {
        h.nomeNaTela = () => 'vulto';
        reset({ alvoSelecionado: 'pj:Goblin' });
        const { container } = render(<AlvoDaMira3D />);
        expect(container.querySelector('strong').textContent).toBe('vulto');
        expect(container.textContent).not.toContain('Goblin');
    });
    it('✕ solta alvo e figura falsa', () => {
        reset({ alvoSelecionado: 'pj:Goblin', miradoFantasma: null });
        render(<AlvoDaMira3D />);
        fireEvent.click(screen.getByRole('button', { name: 'Soltar o alvo' }));
        expect(useStore.getState().alvoSelecionado).toBeNull();
        expect(useStore.getState().miradoFantasma).toBeNull();
        expect(screen.getByText(/Clique num personagem para mirar/)).toBeTruthy();
    });
    it('✕ solta a figura falsa mirada', () => {
        reset({ miradoFantasma: 'Eco' });
        render(<AlvoDaMira3D />);
        fireEvent.click(screen.getByRole('button', { name: 'Soltar o alvo' }));
        expect(useStore.getState().miradoFantasma).toBeNull();
    });
    it('aviso de bloqueio aparece com o motivo e some após 4s', () => {
        vi.useFakeTimers();
        reset({ alvoSelecionado: 'pj:Goblin' });
        render(<AlvoDaMira3D />);
        act(() => { window.dispatchEvent(new CustomEvent(EVENTO_MIRA_BLOQUEADA, { detail: { motivo: 'Só em combate.' } })); });
        expect(screen.getByRole('status').textContent).toContain('Só em combate.');
        expect(screen.queryByText(/Alvo:/)).toBeNull();
        act(() => { vi.advanceTimersByTime(3900); });
        expect(screen.queryByRole('status')).not.toBeNull();
        act(() => { vi.advanceTimersByTime(200); });
        expect(screen.queryByRole('status')).toBeNull();
        expect(screen.getByText(/Alvo:/)).toBeTruthy();
    });
    it('aviso sem motivo usa texto padrão; novo aviso reinicia o prazo', () => {
        vi.useFakeTimers();
        render(<AlvoDaMira3D />);
        act(() => { window.dispatchEvent(new CustomEvent(EVENTO_MIRA_BLOQUEADA)); });
        expect(screen.getByRole('status').textContent).toContain('Não dá para mirar');
        act(() => { vi.advanceTimersByTime(3000); });
        act(() => { window.dispatchEvent(new CustomEvent(EVENTO_MIRA_BLOQUEADA, { detail: { motivo: 'Outro' } })); });
        act(() => { vi.advanceTimersByTime(3000); });
        expect(screen.getByRole('status').textContent).toContain('Outro');
        act(() => { vi.advanceTimersByTime(1100); });
        expect(screen.queryByRole('status')).toBeNull();
    });
    it('desmontar remove o ouvinte (sem erro ao disparar depois)', () => {
        const { unmount } = render(<AlvoDaMira3D />);
        unmount();
        expect(() => window.dispatchEvent(new CustomEvent(EVENTO_MIRA_BLOQUEADA, { detail: { motivo: 'x' } }))).not.toThrow();
    });
});
