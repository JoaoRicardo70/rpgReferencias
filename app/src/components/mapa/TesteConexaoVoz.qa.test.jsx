import React from 'react';
import { render, cleanup, fireEvent, act, screen } from '@testing-library/react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import TesteConexaoVoz from './TesteConexaoVoz';
import { testarConexaoVoz } from '../../services/testeConexaoVoz';
import { montarIceServers, diagnosticoDeConexao, TURN_RESERVA_PEERJS } from '../../core/iceServers';

vi.mock('../../services/testeConexaoVoz', () => ({ testarConexaoVoz: vi.fn() }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('TesteConexaoVoz', () => {
    it('desabilita enquanto testa, mostra o resultado e permite testar de novo (limpando o anterior)', async () => {
        let resolver;
        testarConexaoVoz.mockImplementation(() => new Promise(r => { resolver = r; }));
        render(<TesteConexaoVoz />);
        const botao = screen.getByRole('button');
        expect(screen.queryByRole('status')).toBeNull();
        fireEvent.click(botao);
        expect(botao.disabled).toBe(true);
        expect(botao.textContent).toContain('Testando');
        fireEvent.click(botao);
        expect(testarConexaoVoz).toHaveBeenCalledTimes(1);
        await act(async () => { resolver(['host', 'relay']); });
        expect(botao.disabled).toBe(false);
        expect(screen.getByRole('status').className).toContain('ok');
        fireEvent.click(botao);
        expect(screen.queryByRole('status')).toBeNull();
        await act(async () => { resolver([]); });
        expect(screen.getByRole('status').className).toContain('erro');
    });
});

describe('iceServers: bordas', () => {
    const env = { VITE_TURN_URLS: 'turn:meu:3478', VITE_TURN_USERNAME: 'u', VITE_TURN_CREDENTIAL: 'c' };
    it('TURN próprio completo substitui a reserva; incompleto mantém a reserva', () => {
        expect(JSON.stringify(montarIceServers(env))).not.toContain('peerjs');
        expect(JSON.stringify(montarIceServers({ ...env, VITE_TURN_CREDENTIAL: '' }))).toContain('turn.peerjs.com');
    });
    it('mexer no resultado não altera a reserva original', () => {
        montarIceServers({}).at(-1).urls.push('turn:x');
        expect(TURN_RESERVA_PEERJS.urls).toHaveLength(2);
    });
    it('diagnóstico: relay sozinho é ok; tipos desconhecidos e ausência são erro', () => {
        expect(diagnosticoDeConexao(['relay']).nivel).toBe('ok');
        expect(diagnosticoDeConexao(['prflx']).nivel).toBe('erro');
        expect(diagnosticoDeConexao().nivel).toBe('erro');
    });
});
