import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const h = vi.hoisted(() => ({ permissao: 'granted', suportadas: true, pedir: vi.fn(async () => 'granted') }));
vi.mock('../../services/notificacoes', () => ({
    notificacoesSuportadas: () => h.suportadas,
    permissaoNotificacao: () => h.permissao,
    pedirPermissaoNotificacao: (...a) => h.pedir(...a),
}));

import { BotaoModoAusente, AvisoModoAusente } from './ModoAusente';
import useStore from '../../stores/useStore';
import { CHAVE_MODO_AUSENTE } from '../../core/modoAusente';

beforeEach(() => { localStorage.clear(); h.permissao = 'granted'; h.suportadas = true; h.pedir.mockClear(); useStore.setState({ modoAusente: false, isMestre: false, personaIAEscolhida: 'sexta' }); });
afterEach(() => cleanup());

describe('🚶 BotaoModoAusente e AvisoModoAusente', () => {
    it('liga e desliga, guardando neste aparelho', async () => {
        render(<BotaoModoAusente />);
        const b = screen.getByRole('button');
        expect(b.getAttribute('aria-pressed')).toBe('false');
        await act(async () => { fireEvent.click(b); });
        expect(useStore.getState().modoAusente).toBe(true);
        expect(localStorage.getItem(CHAVE_MODO_AUSENTE)).toBe('1');
        expect(b.textContent).toContain('💤');
        await act(async () => { fireEvent.click(b); });
        expect(useStore.getState().modoAusente).toBe(false);
        expect(localStorage.getItem(CHAVE_MODO_AUSENTE)).toBeNull();
    });
    it('ao ligar pede a permissão de notificação se ainda não foi dada', async () => {
        h.permissao = 'default';
        render(<BotaoModoAusente />);
        await act(async () => { fireEvent.click(screen.getByRole('button')); });
        expect(h.pedir).toHaveBeenCalledTimes(1);
        h.permissao = 'denied';
        await act(async () => { fireEvent.click(screen.getByRole('button')); });
        await act(async () => { fireEvent.click(screen.getByRole('button')); });
        expect(h.pedir).toHaveBeenCalledTimes(1);
    });
    it('a faixa só aparece ligado, diz quem avisa e o "Voltei" desliga', () => {
        const { container } = render(<AvisoModoAusente />);
        expect(container.querySelector('.aviso-ausente')).toBeNull();
        act(() => { useStore.setState({ modoAusente: true }); });
        expect(screen.getByRole('status').textContent).toContain('Sexta-Feira te avisa');
        fireEvent.click(screen.getByRole('button', { name: /Voltei/ }));
        expect(useStore.getState().modoAusente).toBe(false);
    });
    it('o Mestre com a BB escolhida vê a BB na faixa; jogador vê sempre a Sexta', () => {
        useStore.setState({ modoAusente: true, isMestre: true, personaIAEscolhida: 'bb' });
        render(<AvisoModoAusente />);
        expect(screen.getByRole('status').textContent).toContain('BB te avisa');
        cleanup();
        useStore.setState({ isMestre: false });
        render(<AvisoModoAusente />);
        expect(screen.getByRole('status').textContent).toContain('Sexta-Feira te avisa');
    });
    it('avisa quando o aparelho não vai receber, e oferece permitir', async () => {
        useStore.setState({ modoAusente: true });
        h.permissao = 'denied';
        const { unmount } = render(<AvisoModoAusente />);
        expect(screen.getByRole('status').textContent).toContain('bloqueadas');
        unmount();
        h.permissao = 'default';
        render(<AvisoModoAusente />);
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Permitir/ })); });
        expect(h.pedir).toHaveBeenCalledTimes(1);
    });
});
