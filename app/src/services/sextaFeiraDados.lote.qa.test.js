import { describe, it, expect, vi, beforeEach } from 'vitest';
const mocks = vi.hoisted(() => ({ runTransaction: vi.fn() }));
vi.mock('firebase/database', () => ({
    ref: vi.fn((db, p) => p), runTransaction: mocks.runTransaction,
    get: vi.fn(), set: vi.fn(), push: vi.fn(), remove: vi.fn(), query: vi.fn(), orderByKey: vi.fn(), startAt: vi.fn(), limitToLast: vi.fn(), onValue: vi.fn(), update: vi.fn(),
}));
vi.mock('./firebase-config', () => ({ db: {} }));
import { anexarNaFicha, removerDaFicha } from './sextaFeiraDados';

let saida;
const simular = (atual) => mocks.runTransaction.mockImplementation(async (r, fn) => { saida = fn(atual); return { committed: true }; });
beforeEach(() => { mocks.runTransaction.mockReset(); });

describe('gravação e remoção em lote', () => {
    it('anexa a lista numa só transação, na ordem, com o mesmo concedidoEm', async () => {
        simular({ 0: { id: 'a' } });
        await anexarNaFicha('M1', 'Ana', 'poderes', [{ id: 'p' }, { id: 'f' }]);
        expect(mocks.runTransaction).toHaveBeenCalledTimes(1);
        expect(saida.map(i => i.id)).toEqual(['a', 'p', 'f']);
        expect(saida[1].concedidoEm).toBe(saida[2].concedidoEm);
    });
    it('lista vazia é erro', async () => {
        await expect(anexarNaFicha('M1', 'Ana', 'poderes', [])).rejects.toThrow(/insuficientes/);
        await expect(removerDaFicha('M1', 'Ana', 'poderes', [])).rejects.toThrow(/insuficientes/);
    });
    it('remove vários ids', async () => {
        simular([{ id: 'a' }, { id: 'p' }, { id: 'f' }]);
        expect(await removerDaFicha('M1', 'Ana', 'poderes', ['p', 'f'])).toBe(true);
        expect(saida).toEqual([{ id: 'a' }]);
    });
});
