import { describe, it, expect, vi, beforeEach } from 'vitest';

// Transação em memória: a função devolve undefined = abortada.
const nos = {};
vi.mock('firebase/database', async (original) => ({
    ...(await original()),
    ref: (_, caminho) => caminho,
    runTransaction: vi.fn((caminho, mudar) => {
        const novo = mudar(nos[caminho] ?? null);
        if (novo !== undefined && novo !== null) nos[caminho] = novo;
        return Promise.resolve({ committed: novo !== undefined, snapshot: { val: () => nos[caminho] ?? null } });
    }),
}));
vi.mock('./firebase-config', () => ({ db: {}, auth: {}, storage: {} }));

import { runTransaction } from 'firebase/database';
import useStore from '../stores/useStore';
import { reivindicarEmpurrao } from './firebase-sync';

const CAMINHO = 'mesas/m/cenario/empurroes/e1';
beforeEach(() => { useStore.setState({ mesaId: 'm' }); nos[CAMINHO] = { id: 'e1' }; });

describe('reivindicarEmpurrao', () => {
    it('executor e resolvendo são reservas independentes, cada uma uma única vez', async () => {
        expect(await reivindicarEmpurrao('e1', 'Carla')).toBe(true);
        expect(await reivindicarEmpurrao('e1', 'Golem')).toBe(false);
        expect(await reivindicarEmpurrao('e1', 'ap_1', 'resolvendo')).toBe(true);
        expect(await reivindicarEmpurrao('e1', 'ap_2', 'resolvendo')).toBe(false);
        expect(await reivindicarEmpurrao('e1', 'ap_1', 'resolvendo')).toBe(false);
        expect(nos[CAMINHO]).toEqual({ id: 'e1', executor: 'Carla', resolvendo: 'ap_1' });
    });
    it('pedido que já não existe: false', async () => {
        expect(await reivindicarEmpurrao('e9', 'ap_1', 'resolvendo')).toBe(false);
    });
    it('falha na gravação: null', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        runTransaction.mockImplementationOnce(() => Promise.reject(new Error('sem rede')));
        expect(await reivindicarEmpurrao('e1', 'ap_1', 'resolvendo')).toBeNull();
    });
});
