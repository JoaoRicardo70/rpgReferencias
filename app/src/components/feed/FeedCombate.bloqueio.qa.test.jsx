import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import FeedCombate from './FeedCombate';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
function montar(alvosArea) {
    const state = { feedCombate: [{ tipo: 'acerto', ts: 1, nome: 'Heroi', acertoTotal: 15, rolagem: '1d20', alvosArea }], isMestre: false, minhaFicha: {} };
    useStore.mockImplementation((s) => (typeof s === 'function' ? s(state) : state));
    return render(<FeedCombate />).container.textContent;
}
afterEach(() => cleanup());

describe('FeedCombate - bloqueio parcial', () => {
    it('bloqueado: diz que parte passou, sem "Superou"', () => {
        const t = montar([{ nome: 'Vilao', acertou: true, bloqueado: 'nenhum', evasao: 50, defesa: 20 }]);
        expect(t).toContain('Vilao bloqueou (Def: 20), mas parte do golpe passou');
        expect(t).not.toContain('Superou');
    });
    it('sem bloqueado segue igual; cancelado tem prioridade', () => {
        const t = montar([{ nome: 'Vilao', acertou: true, defesa: 10 }, { nome: 'Goblin', acertou: false, defesa: 30 }, { nome: 'Aliado', cancelado: true, bloqueado: 'reduzidos', acertou: true }]);
        expect(t).toContain('Superou Vilao'); expect(t).toContain('Falhou vs Goblin'); expect(t).toContain('Cancelado antes de atingir Aliado');
        expect(t).not.toContain('parte do golpe passou');
    });
});
