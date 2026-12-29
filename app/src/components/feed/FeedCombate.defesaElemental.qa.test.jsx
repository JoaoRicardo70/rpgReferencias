import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import FeedCombate from './FeedCombate';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
function montar(alvosArea) {
    const state = { feedCombate: [{ tipo: 'acerto', ts: 1, nome: 'Vilao', acertoTotal: 15, rolagem: '1d20', alvosArea }], isMestre: false, minhaFicha: {} };
    useStore.mockImplementation((s) => (typeof s === 'function' ? s(state) : state));
    return render(<FeedCombate />).container.textContent;
}
afterEach(() => cleanup());

describe('FeedCombate - defesa com elemento', () => {
    it('mostra "defendeu com Água" só em quem defendeu', () => {
        const t = montar([{ nome: 'Heroi', acertou: true, defesa: 10, defesaElemental: 'agua' }, { nome: 'Aliado', acertou: true, defesa: 10 }]);
        expect(t).toMatch(/defendeu com [^A-Za-z]*Água/);
        expect(t.match(/defendeu com/g)).toHaveLength(1);
    });
    it('id desconhecido não quebra', () => expect(montar([{ nome: 'Heroi', acertou: true, defesa: 10, defesaElemental: 'xis' }])).toContain('defendeu com'));
});
