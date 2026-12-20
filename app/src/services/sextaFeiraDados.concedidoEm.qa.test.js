import { describe, it, expect, vi, beforeEach } from 'vitest';
const tx = vi.hoisted(() => ({ fn: vi.fn() }));
vi.mock('firebase/database', () => ({
    ref: vi.fn((db, p) => p), runTransaction: vi.fn(async (r, up) => { tx.fn(r, up); return { committed: true }; }),
    get: vi.fn(), set: vi.fn(), push: vi.fn(), remove: vi.fn(), query: vi.fn(), orderByKey: vi.fn(), startAt: vi.fn(), limitToLast: vi.fn(), onValue: vi.fn(), update: vi.fn(),
}));
vi.mock('./firebase-config', () => ({ db: {} }));
import { anexarNaFicha } from './sextaFeiraDados';
import { mesclarComRemoto } from '../core/utils';

describe('anexarNaFicha carimba concedidoEm', () => {
    beforeEach(() => tx.fn.mockClear());
    it('o item anexado aparece na cópia local divergente da base', async () => {
        await anexarNaFicha('M1', 'Ana', 'poderes', { id: 'n1', nome: 'Novo' });
        const up = tx.fn.mock.calls[0][1];
        const saida = up([{ id: 'a', nome: 'A' }]);
        const novo = saida.find(i => i.id === 'n1');
        expect(typeof novo.concedidoEm).toBe('number');
        const base = [{ id: 'a', nome: 'A' }];
        const local = [{ id: 'a', nome: "A'" }];
        const r = mesclarComRemoto({ poderes: base }, { poderes: local }, { poderes: saida }).poderes;
        expect(r.map(i => i.id)).toEqual(['a', 'n1']);
        expect(r[0].nome).toBe("A'");
    });
    it('não muta o objeto original', async () => {
        const obj = { id: 'z', nome: 'Z' };
        await anexarNaFicha('M1', 'Ana', 'poderes', obj);
        expect(obj.concedidoEm).toBeUndefined();
    });
});
