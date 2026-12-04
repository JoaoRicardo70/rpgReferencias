import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import FeedCombate from './FeedCombate';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({ revelarEntradaFeed: vi.fn() }));

const montar = (feed, isMestre) => {
    const state = { feedCombate: feed, isMestre, minhaFicha: {} };
    useStore.mockImplementation((s) => (typeof s === 'function' ? s(state) : state));
    return render(<FeedCombate />).container;
};
const dano = (extra) => ({ tipo: 'dano', nome: 'Boss', dano: 35, letalidade: 0, atributosUsados: 'Força', alvoNome: 'Ana', alvoSobreviveu: true, danoAplicado: 52, ...extra });
afterEach(() => cleanup());

describe('FeedCombate - Tipos e circunstancia', () => {
    it.each([true, false])('Tipos aparecem para Mestre=%s', (m) => {
        const c = montar([dano({ tiposDano: ['cortante', 'magico'] })], m);
        expect(c.querySelector('.feed-tipos-dano').textContent).toBe('🔪 Cortante · ✨ Mágico');
    });
    it('Mestre ve o numero da circunstancia, com sinal', () => {
        expect(montar([dano({ ajusteGolpe: 50 })], true).textContent).toContain('Circunstância +50%');
        cleanup();
        expect(montar([dano({ ajusteGolpe: -30 })], true).textContent).toContain('Circunstância -30%');
    });
    it('jogador nao ve circunstancia nem o texto das reducoes', () => {
        const c = montar([dano({ ajusteGolpe: 50, textoReducao: '35 → +50% Circunstância → 52' })], false);
        expect(c.textContent).not.toMatch(/Circunst|50%/);
    });
    it('entrada antiga, lista vazia ou invalida: nada extra', () => {
        const c = montar([dano(), dano({ tiposDano: [] }), dano({ tiposDano: 'cortante', ajusteGolpe: 0 })], true);
        expect(c.querySelector('.feed-tipos-dano')).toBeNull();
        expect(c.textContent).not.toContain('Circunstância');
    });
});
