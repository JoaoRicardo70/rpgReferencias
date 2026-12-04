import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import FeedCombate from './FeedCombate';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));

function montar(isMestre) {
    const state = { feedCombate: [{ tipo: 'dano', nome: 'Ana', dano: 100, danoAplicado: 100, fatorVida: 1, danoNaBarra: 1234, letalidade: 0, atributosUsados: 'Força', alvoNome: 'Bia', alvoSobreviveu: true, overkill: 0 }], isMestre, minhaFicha: {} };
    useStore.mockImplementation((sel) => sel(state));
    return render(<FeedCombate />).container.textContent;
}
afterEach(cleanup);

describe('FeedCombate: numero na barra e so do Mestre', () => {
    it('Mestre ve', () => { expect(montar(true)).toContain('Vida de Combate: 1.234 na barra'); });
    it('jogador nao ve', () => {
        const t = montar(false);
        expect(t).not.toContain('Vida de Combate');
        expect(t).not.toContain('1.234');
    });
});
