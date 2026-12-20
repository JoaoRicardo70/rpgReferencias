import { describe, it, expect, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => ({ runTransaction: vi.fn() }));
vi.mock('firebase/database', () => ({
    ref: vi.fn((db, caminho) => ({ caminho })),
    runTransaction: mocks.runTransaction,
    get: vi.fn(), set: vi.fn(), push: vi.fn(), remove: vi.fn(),
    query: vi.fn(), orderByKey: vi.fn(), startAt: vi.fn(), limitToLast: vi.fn(),
}));
vi.mock('./firebase-config', () => ({ db: { fake: true } }));

import { removerDaFicha } from './sextaFeiraDados';

// Simula o Firebase: roda o callback com o valor atual e devolve committed.
function simular(valorAtual, committed = true) {
    let devolvido;
    mocks.runTransaction.mockImplementation(async (r, fn) => { devolvido = fn(valorAtual); return { committed }; });
    return () => devolvido;
}
beforeEach(() => { mocks.runTransaction.mockReset(); });

describe('removerDaFicha', () => {
    it('remove pelo id, devolve true e usa o caminho sanitizado', async () => {
        const lido = simular([{ id: 'a' }, { id: 'b' }]);
        expect(await removerDaFicha('M1', 'Ana', 'poderes', 'a')).toBe(true);
        expect(lido()).toEqual([{ id: 'b' }]);
        expect(mocks.runTransaction.mock.calls[0][0].caminho).toBe('mesas/M1/personagens/Ana/poderes');
    });
    it('item ausente: devolve false e a lista continua igual', async () => {
        const lido = simular([{ id: 'b' }]);
        expect(await removerDaFicha('M1', 'Ana', 'poderes', 'a')).toBe(false);
        expect(lido()).toEqual([{ id: 'b' }]);
    });
    it('valor null (cache vazio) devolve lista vazia, nao undefined, e false', async () => {
        const lido = simular(null);
        expect(await removerDaFicha('M1', 'Ana', 'inventario', 'a')).toBe(false);
        expect(lido()).toEqual([]);
    });
    it('objeto estilo Firebase tambem funciona', async () => {
        simular({ 0: { id: 'a' }, 1: { id: 'b' } });
        expect(await removerDaFicha('M1', 'Ana', 'poderes', 'b')).toBe(true);
    });
    it('havia mas o banco nao confirmou: erro', async () => {
        simular([{ id: 'a' }], false);
        await expect(removerDaFicha('M1', 'Ana', 'poderes', 'a')).rejects.toThrow(/não confirmou/);
    });
    it('nao havia e nao commitou: false sem erro', async () => {
        simular([], false);
        expect(await removerDaFicha('M1', 'Ana', 'poderes', 'a')).toBe(false);
    });
    it.each([
        ['', 'Ana', 'poderes', 'a'], ['M1', '', 'poderes', 'a'], ['M1', 'Ana', '', 'a'], ['M1', 'Ana', 'poderes', undefined], ['M1', 'Ana', 'poderes', null],
    ])('dados insuficientes (%j) lanca erro', async (...args) => {
        await expect(removerDaFicha(...args)).rejects.toThrow(/insuficientes/);
        expect(mocks.runTransaction).not.toHaveBeenCalled();
    });
    it('id 0 e valido', async () => {
        simular([{ id: 0 }]);
        expect(await removerDaFicha('M1', 'Ana', 'poderes', 0)).toBe(true);
    });
});
