import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';

vi.mock('../../services/firebase-config', () => ({ db: {} }));
vi.mock('../../services/firebase-sync', () => ({
    salvarCamposPersonagem: vi.fn(), salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(),
    salvarFichaAlvoSilencioso: vi.fn(), iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));
vi.mock('../../services/registro-sync', () => ({
    iniciarListenerRegistro: vi.fn(() => () => {}),
    definirLiberacao: vi.fn(() => Promise.resolve(true)),
    criarPedido: vi.fn(() => Promise.resolve(true)),
    removerPedido: vi.fn(() => Promise.resolve(true)),
    salvarModelo: vi.fn(),
    removerModelo: vi.fn(),
}));
vi.mock('../../services/ensinar', () => ({ enviarEnsinamento: vi.fn(() => Promise.resolve({ ok: true })) }));

import CompendioRegistro from './CompendioRegistro';
import useStore from '../../stores/useStore';

const montar = (isMestre) => {
    useStore.setState({ isMestre, meuNome: isMestre ? 'Narrador' : 'Aluno', minhaFicha: {}, personagens: { Aluno: { poderes: [] } } });
    return render(<CompendioRegistro />);
};
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, personagens: {} }); });

describe('Grimório Supremo - Técnicas da Força', () => {
    it('o Mestre vê o catálogo da Força', () => {
        montar(true);
        expect(screen.getByText('🌌 Técnicas da Força')).toBeTruthy();
        expect(screen.getByLabelText('Ensinar para')).toBeTruthy();
    });
    it('o jogador não vê', () => {
        montar(false);
        expect(screen.getByText('📚 GRIMÓRIO SUPREMO')).toBeTruthy();
        expect(screen.queryByText('🌌 Técnicas da Força')).toBeNull();
        expect(screen.queryByLabelText('Ensinar para')).toBeNull();
        expect(screen.queryByRole('button', { name: /^Ensinar / })).toBeNull();
    });
});
