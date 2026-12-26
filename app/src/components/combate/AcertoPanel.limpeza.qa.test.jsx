import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import AcertoPanel from './AcertoPanel';
import useStore from '../../stores/useStore';
import { calcularAcerto } from '../../core/engine';

vi.mock('../../stores/useStore');
vi.mock('../../core/engine', () => ({ calcularAcerto: vi.fn(() => ({ acertoTotal: 25, rolagem: '1d20' })) }));
vi.mock('../../core/attributes', () => ({ getPoderesDefesa: vi.fn(() => 0), getEfeitosDeClasse: vi.fn(() => []) }));
vi.mock('../../services/firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn() }));

const usar = (extra = {}) => {
    const state = {
        minhaFicha: { inventario: [], ataqueConfig: {}, posicao: { x: 0, y: 0, z: 0 } }, meuNome: 'Heroi', setAbaAtiva: vi.fn(), updateFicha: vi.fn(),
        alvoSelecionado: null, personagens: {}, cenario: {}, ...extra,
    };
    useStore.mockImplementation((sel) => (sel ? sel(state) : state));
};
beforeEach(() => { vi.clearAllMocks(); vi.spyOn(window, 'alert').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Acerto - limpeza', () => {
    it('chips de atributo alternam e vao para a rolagem', () => {
        usar(); render(<AcertoPanel />);
        const dex = screen.getByLabelText('Destreza'); const forca = screen.getByLabelText('Forca');
        expect(dex.checked).toBe(true);
        fireEvent.click(forca); fireEvent.click(dex);
        expect(forca.closest('label').classList.contains('ativo')).toBe(true);
        expect(dex.closest('label').classList.contains('ativo')).toBe(false);
        fireEvent.click(screen.getByRole('button', { name: 'ROLAR ACERTO LIVRE' }));
        expect(JSON.stringify(calcularAcerto.mock.calls[0])).toContain('["forca"]');
    });
    it('sem alvo: rolagem livre, sem alerta', () => {
        usar(); render(<AcertoPanel />);
        expect(screen.getByText(/rolagem é livre/)).toBeTruthy();
        expect(screen.getByRole('button', { name: 'ROLAR ACERTO LIVRE' }).disabled).toBe(false);
        expect(screen.queryByRole('alert')).toBeNull();
    });
    it('fora de alcance: alerta e botao bloqueado', () => {
        usar({ alvoSelecionado: 'pj:Alvo', personagens: { Alvo: { isNPC: true, posicao: { x: 50, y: 50, z: 0 } } } });
        render(<AcertoPanel />);
        expect(screen.getByRole('alert').textContent).toContain('FORA DE ALCANCE');
        expect(screen.getByRole('button', { name: 'MUITO LONGE PARA LANÇAR' }).disabled).toBe(true);
    });
    it('Arma Proficiente mostra o bonus', () => {
        usar({ minhaFicha: { inventario: [], proficienciaBase: 3, posicao: { x: 0, y: 0 } } }); render(<AcertoPanel />);
        fireEvent.click(screen.getByLabelText(/Arma Proficiente/));
        expect(screen.getByLabelText(/Arma Proficiente/).closest('label').textContent).toContain('+3');
    });
});
