import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import VantagensElementaisPainel from './VantagensElementaisPainel';
import useStore from '../../stores/useStore';
import { salvarCenarioCompleto } from '../../services/firebase-sync';

// QA - Painel do Mestre: força e turnos dos efeitos pela energia.
vi.mock('../../services/firebase-sync', async (o) => ({ ...(await o()), salvarCenarioCompleto: vi.fn() }));

const base = useStore.getState();
const preparar = (vantagensElementais) => useStore.setState({ isMestre: true, meuNome: 'Mestre', minhaFicha: { poderes: [] }, adicionarAviso: vi.fn(), personagens: {}, cenario: { zonas: [], ...(vantagensElementais ? { vantagensElementais } : {}) } });
const cfg = () => useStore.getState().cenario.vantagensElementais;
const forca = () => screen.getByLabelText(/Força dos efeitos pela energia/);
const turnos = () => screen.getByLabelText(/Turnos a mais pela energia/);
const voltar = () => screen.queryByRole('button', { name: 'Voltar ao padrão' });

beforeEach(() => {
    vi.clearAllMocks(); useStore.setState(base, true);
    salvarCenarioCompleto.mockImplementation((c) => { useStore.getState().setCenario(c); return Promise.resolve(true); });
});
afterEach(() => cleanup());

describe('Painel: efeitos pela energia', () => {
    it('começa em 50% e 1 turno, sem "Voltar ao padrão"; turnos de 0 a 5', () => {
        preparar(); render(<VantagensElementaisPainel />);
        expect(forca().value).toBe('50');
        expect(turnos().value).toBe('1');
        expect([...turnos().options].map(o => o.value)).toEqual(['0', '1', '2', '3', '4', '5']);
        expect(voltar()).toBeNull();
    });
    it('grava os dois campos como número e "Voltar ao padrão" repõe', () => {
        preparar(); render(<VantagensElementaisPainel />);
        fireEvent.change(forca(), { target: { value: '80' } }); fireEvent.blur(forca());
        fireEvent.change(turnos(), { target: { value: '3' } });
        expect(cfg()).toMatchObject({ energiaEfeito: 80, energiaTurnos: 3, energia: 25, emSi: 50 });
        fireEvent.click(voltar());
        expect(cfg()).toMatchObject({ energiaEfeito: 50, energiaTurnos: 1 });
        expect(forca().value).toBe('50');
        expect(voltar()).toBeNull();
    });
    it('só os turnos fora do padrão já mostram o botão; 0 é aceito', () => {
        preparar({ energiaTurnos: 0 }); render(<VantagensElementaisPainel />);
        expect(turnos().value).toBe('0');
        expect(voltar()).not.toBeNull();
    });
    it('jogador não vê o painel', () => {
        preparar(); useStore.setState({ isMestre: false });
        const { container } = render(<VantagensElementaisPainel />);
        expect(container.innerHTML).toBe('');
    });
});
