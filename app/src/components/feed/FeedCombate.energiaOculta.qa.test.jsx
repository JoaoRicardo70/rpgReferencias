import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import FeedCombate from './FeedCombate';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({ revelarEntradaFeed: vi.fn() }));

function texto(meuNome, isMestre) {
    const state = { feedCombate: [{ tipo: 'dano', nome: 'Heroi', dano: 35, letalidade: 0, atributosUsados: 'Força', detalheEnergia: '', detalheEnergiaOculta: 'CUSTO-SECRETO' }], isMestre, meuNome, minhaFicha: {} };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    return render(<FeedCombate />).container.textContent;
}
beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });
afterEach(() => cleanup());

describe('FeedCombate: detalheEnergiaOculta', () => {
    it('dono ve', () => expect(texto('Heroi', false)).toContain('CUSTO-SECRETO'));
    it('Mestre ve', () => expect(texto('Mestre', true)).toContain('CUSTO-SECRETO'));
    it('outro jogador nao ve', () => {
        const t = texto('Vilao', false);
        expect(t).toContain('Heroi');
        expect(t).not.toContain('CUSTO-SECRETO');
        expect(t).not.toContain('🫥');
    });
});
