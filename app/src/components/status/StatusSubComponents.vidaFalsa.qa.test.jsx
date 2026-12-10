import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { StatusVitalBar } from './StatusSubComponents';
import * as StatusFormContext from './StatusFormContext';
import useStore from '../../stores/useStore';

vi.mock('./StatusFormContext', async (importOriginal) => ({ ...(await importOriginal()), useStatusForm: vi.fn() }));
vi.mock('../../services/firebase-sync');

const ficha = { vida: { base: 1000000, atual: 800000 }, mana: { base: 1000000, atual: 800000 } };

function montar(vitalKey, { pct = 50, isMestre = false, alvo = 'Alice' } = {}) {
    StatusFormContext.useStatusForm.mockReturnValue({
        ficha,
        getVitalMax: (k, f) => parseFloat(f[k]?.base) || 0,
        getVitalMaxEstavel: (k, f) => parseFloat(f[k]?.base) || 0,
    });
    useStore.setState({
        meuNome: 'Alice', isMestre,
        personagens: { Mestre1: { poderes: [{ id: 'p1', ativa: true }] } },
        cenario: {
            ilusoes: {
                i1: {
                    id: 'i1', usuario: 'Mestre1', poderId: 'p1', rank: 5, sentidos: ['visao'], criadoEm: 1,
                    alvos: [{ nome: 'Alice', estado: 'oculta', cd: 10 }],
                    mapa: { v1: { id: 'v1', tipo: 'vida', quem: alvo, pct, cena: 'default', criadoEm: 2 } },
                },
            },
        },
    });
    return render(<StatusVitalBar vitalKey={vitalKey} label={vitalKey} color="#ff0000" borderC="#ff0000" />);
}

afterEach(() => { cleanup(); useStore.setState({ isMestre: false, cenario: {} }); });

describe('StatusVitalBar - Vida falsa sobre mim', () => {
    it('desenha a Vida falsa sem alterar a ficha', () => {
        montar('vida');
        expect(screen.getByText('500 / 1.000')).toBeDefined();
        expect(ficha.vida.atual).toBe(800000);
    });
    it('0% mostra zero', () => {
        montar('vida', { pct: 0 });
        expect(screen.getByText('0 / 1.000')).toBeDefined();
    });
    it('outras energias nao sao falseadas', () => {
        montar('mana');
        expect(screen.getByText('800 / 1.000')).toBeDefined();
    });
    it('o Mestre ve o real', () => {
        montar('vida', { isMestre: true });
        expect(screen.getByText('800 / 1.000')).toBeDefined();
    });
    it('Vida falsa de outro personagem nao muda a minha', () => {
        montar('vida', { alvo: 'Bruno' });
        expect(screen.getByText('800 / 1.000')).toBeDefined();
    });
});
