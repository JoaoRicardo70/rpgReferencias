import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import VantagensElementaisPainel from './VantagensElementaisPainel';
import useStore from '../../stores/useStore';
import { salvarCenarioCompleto } from '../../services/firebase-sync';

// QA - Painel do Mestre: porcentagem das vantagens entre energias.
vi.mock('../../services/firebase-sync', async (o) => ({ ...(await o()), salvarCenarioCompleto: vi.fn() }));

const base = useStore.getState();
const preparar = (vantagensElementais) => useStore.setState({ isMestre: true, meuNome: 'Mestre', minhaFicha: { poderes: [] }, adicionarAviso: vi.fn(), personagens: {}, cenario: { zonas: [], ...(vantagensElementais ? { vantagensElementais } : {}) } });
const cfg = () => useStore.getState().cenario.vantagensElementais;
const campo = () => screen.getByLabelText(/Energia \(Aura > Mana > Chakra > Aura\)/);
const voltar = () => screen.queryByRole('button', { name: 'Voltar ao padrão' });
const digitar = (v) => { fireEvent.change(campo(), { target: { value: v } }); fireEvent.blur(campo()); };

beforeEach(() => {
    vi.clearAllMocks(); useStore.setState(base, true);
    salvarCenarioCompleto.mockImplementation((c) => { useStore.getState().setCenario(c); return Promise.resolve(true); });
});
afterEach(() => cleanup());

describe('Painel: energia', () => {
    it('começa em 25 sem "Voltar ao padrão"', () => {
        preparar(); render(<VantagensElementaisPainel />);
        expect(campo().value).toBe('25');
        expect(voltar()).toBeNull();
    });
    it('grava energia e "Voltar ao padrão" repõe 25', () => {
        preparar(); render(<VantagensElementaisPainel />);
        digitar('40');
        expect(cfg().energia).toBe(40);
        fireEvent.click(voltar());
        expect(cfg().energia).toBe(25);
        expect(campo().value).toBe('25');
        expect(voltar()).toBeNull();
    });
    it('limita a 0..100 e aceita 0', () => {
        preparar(); render(<VantagensElementaisPainel />);
        digitar('500'); expect(cfg().energia).toBe(100);
        digitar('-3'); expect(cfg().energia).toBe(0);
        expect(campo().value).toBe('0');
    });
});
