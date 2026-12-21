import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor } from '@testing-library/react';

const { setMesaIdMock, setMeuNomeMock } = vi.hoisted(() => ({ setMesaIdMock: vi.fn(), setMeuNomeMock: vi.fn() }));

vi.mock('../../stores/useStore', () => {
    const store = { userLogado: 'Heroi', setMesaId: setMesaIdMock, setMeuNome: setMeuNomeMock };
    const useStore = (selector) => (selector ? selector(store) : store);
    useStore.getState = () => store;
    useStore.subscribe = vi.fn(() => () => {});
    return { default: useStore, sanitizarNome: (n) => (n ? n.replace(/[.#$[\]/]/g, '_').trim() : '') };
});

const { getMock } = vi.hoisted(() => ({ getMock: vi.fn() }));
vi.mock('firebase/database', () => ({
    ref: vi.fn((db, path) => ({ path })),
    set: vi.fn(() => Promise.resolve()),
    get: (...a) => getMock(...a),
}));
vi.mock('../../services/firebase-config', () => ({ db: {}, app: {} }));

const { verificarMock, registrarMock } = vi.hoisted(() => ({
    verificarMock: vi.fn(),
    registrarMock: vi.fn(() => Promise.resolve()),
}));
vi.mock('../../services/firebase-sync', () => ({
    verificarMesaExistente: (...a) => verificarMock(...a),
    registrarNovaMesa: (...a) => registrarMock(...a),
    sairConta: vi.fn(),
}));

const { swalFireMock, controle } = vi.hoisted(() => ({ swalFireMock: vi.fn(), controle: { falhar: false } }));
vi.mock('sweetalert2', () => {
    if (controle.falhar) throw new Error('sem rede');
    return { default: { fire: (...a) => swalFireMock(...a) } };
});

import LobbyNeon from './LobbyNeon';

beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    controle.falhar = false;
    getMock.mockResolvedValue({ exists: () => false, val: () => null });
    vi.spyOn(window, 'alert').mockImplementation(() => {});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

// Roda primeiro: enquanto o sweetalert2 nunca carregou, a falha de carregamento ainda pode ser simulada.
describe('LobbyNeon - sweetalert2 nao carrega', () => {
    it('criar mesa: avisa com alert e nao cria nada', async () => {
        controle.falhar = true;
        render(<LobbyNeon />);
        fireEvent.click(await screen.findByText('CRIAR SESSÃO'));
        await waitFor(() => expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('Não consegui abrir a janela')));
        expect(swalFireMock).not.toHaveBeenCalled();
        expect(registrarMock).not.toHaveBeenCalled();
        expect(setMesaIdMock).not.toHaveBeenCalled();
    });
});

describe('LobbyNeon - janelas sob demanda', () => {
    it('criar mesa: primeira janela dispensada nao cria nada', async () => {
        swalFireMock.mockResolvedValue({ isDismissed: true });
        render(<LobbyNeon />);
        fireEvent.click(await screen.findByText('CRIAR SESSÃO'));
        await waitFor(() => expect(swalFireMock).toHaveBeenCalledTimes(1));
        expect(registrarMock).not.toHaveBeenCalled();
        expect(setMesaIdMock).not.toHaveBeenCalled();
    });

    it('criar mesa: confirma com senha e a senha digitada chega em registrarNovaMesa', async () => {
        swalFireMock
            .mockResolvedValueOnce({ isConfirmed: true, isDenied: false, isDismissed: false })
            .mockResolvedValueOnce({ value: 'segredo123' });
        render(<LobbyNeon />);
        fireEvent.click(await screen.findByText('CRIAR SESSÃO'));
        await waitFor(() => expect(registrarMock).toHaveBeenCalledTimes(1));
        const [codigo, nome, senha] = registrarMock.mock.calls[0];
        expect(codigo).toMatch(/^MESA-/);
        expect(nome).toBe('Heroi');
        expect(senha).toBe('segredo123');
        expect(swalFireMock).toHaveBeenCalledTimes(2);
        expect(swalFireMock.mock.calls[1][0].input).toBe('password');
    });

    it('criar mesa: confirma mas deixa a senha vazia nao cria', async () => {
        swalFireMock
            .mockResolvedValueOnce({ isConfirmed: true, isDenied: false, isDismissed: false })
            .mockResolvedValueOnce({ value: '' });
        render(<LobbyNeon />);
        fireEvent.click(await screen.findByText('CRIAR SESSÃO'));
        await waitFor(() => expect(swalFireMock).toHaveBeenCalledTimes(2));
        expect(registrarMock).not.toHaveBeenCalled();
    });

    it('criar mesa: Publica cria sem senha', async () => {
        swalFireMock.mockResolvedValue({ isConfirmed: false, isDenied: true, isDismissed: false });
        render(<LobbyNeon />);
        fireEvent.click(await screen.findByText('CRIAR SESSÃO'));
        await waitFor(() => expect(registrarMock).toHaveBeenCalledTimes(1));
        expect(registrarMock.mock.calls[0][2]).toBe('');
        expect(swalFireMock).toHaveBeenCalledTimes(1);
    });

    it('entrar em mesa protegida com senha errada mostra Acesso Negado', async () => {
        verificarMock.mockResolvedValue({ existe: true, senhaCorreta: false });
        swalFireMock.mockResolvedValueOnce({ value: 'errada' }).mockResolvedValueOnce({});
        render(<LobbyNeon />);
        fireEvent.change(await screen.findByPlaceholderText(/CÓDIGO/), { target: { value: 'mesa-x1' } });
        fireEvent.click(screen.getByText('ACESSAR PORTAL'));
        await waitFor(() => expect(swalFireMock).toHaveBeenCalledTimes(2));
        expect(swalFireMock.mock.calls[1][0].title).toBe('Acesso Negado');
        expect(verificarMock).toHaveBeenLastCalledWith('MESA-X1', 'errada');
        expect(setMesaIdMock).not.toHaveBeenCalled();
    });

    it('entrar em mesa protegida com senha certa entra', async () => {
        verificarMock
            .mockResolvedValueOnce({ existe: true, senhaCorreta: false })
            .mockResolvedValueOnce({ existe: true, senhaCorreta: true, mestres: {} });
        swalFireMock.mockResolvedValueOnce({ value: 'certa' });
        render(<LobbyNeon />);
        fireEvent.change(await screen.findByPlaceholderText(/CÓDIGO/), { target: { value: 'mesa-x1' } });
        fireEvent.click(screen.getByText('ACESSAR PORTAL'));
        await waitFor(() => expect(setMesaIdMock).toHaveBeenCalledWith('MESA-X1'));
    });

    it('entrar: janela de senha dispensada nao entra', async () => {
        verificarMock.mockResolvedValue({ existe: true, senhaCorreta: false });
        swalFireMock.mockResolvedValueOnce({ isDismissed: true, value: undefined });
        render(<LobbyNeon />);
        fireEvent.change(await screen.findByPlaceholderText(/CÓDIGO/), { target: { value: 'mesa-x1' } });
        fireEvent.click(screen.getByText('ACESSAR PORTAL'));
        await waitFor(() => expect(swalFireMock).toHaveBeenCalledTimes(1));
        expect(setMesaIdMock).not.toHaveBeenCalled();
    });
});
