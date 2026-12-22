import { describe, it, expect, vi } from 'vitest';
vi.mock('firebase/database', () => ({ ref: vi.fn(), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));
vi.mock('../services/sextaFeiraDados', () => ({}));
import { idUnico } from './usePedidosCriacao';

describe('idUnico', () => {
    it('estritamente crescente com o mesmo "agora"', () => {
        const ids = Array.from({ length: 50 }, () => idUnico(5000));
        expect(ids[0]).toBe(5000);
        ids.slice(1).forEach((id, i) => expect(id).toBe(ids[i] + 1));
    });
    it('relógio que volta não repete; relógio que avança é usado', () => {
        const a = idUnico(9000);
        expect(idUnico(10)).toBeGreaterThan(a);
        expect(idUnico(20000)).toBe(20000);
    });
    it('sem argumento usa Date.now()', () => {
        const antes = Date.now();
        expect(idUnico()).toBeGreaterThanOrEqual(antes);
    });
});
