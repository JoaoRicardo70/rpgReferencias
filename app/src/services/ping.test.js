import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const h = vi.hoisted(() => ({ estado: { meuNome: 'Ana', cenario: { ativa: 'cenaX' } }, salvar: vi.fn() }));
vi.mock('../stores/useStore', () => ({
    default: { getState: () => h.estado },
    sanitizarNome: (n) => (!n ? '' : String(n).replace(/[.#$[\]/]/g, '_').trim()),
}));
vi.mock('./firebase-sync', () => ({ salvarCaminhosDoCenario: (...a) => h.salvar(...a) }));

import { enviarPing, _reiniciarPing } from './ping';

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1_700_000_000_000);
    h.estado = { meuNome: 'Ana', cenario: { ativa: 'cenaX' } };
    h.salvar.mockReset().mockResolvedValue(undefined);
    _reiniciarPing();
});
afterEach(() => { vi.useRealTimers(); });

describe('services/ping enviarPing', () => {
    it('grava em pings/<nome sanitizado> e devolve o ping', () => {
        h.estado.meuNome = 'Dr. Who#1';
        const p = enviarPing({ x: 3, y: 4, z: 2, cenaId: 'c1' });
        expect(p).toMatchObject({ autor: 'Dr. Who#1', x: 3, y: 4, z: 2, cenaId: 'c1', ts: 1_700_000_000_000 });
        expect(h.salvar).toHaveBeenCalledTimes(1);
        const arg = h.salvar.mock.calls[0][0];
        expect(Object.keys(arg)).toEqual(['pings/Dr_ Who_1']);
        expect(arg['pings/Dr_ Who_1']).toBe(p);
    });
    it('chave sem pontos nem outros caracteres proibidos', () => {
        h.estado.meuNome = 'a.b';
        enviarPing({ x: 1, y: 1 });
        expect(Object.keys(h.salvar.mock.calls[0][0])).toEqual(['pings/a_b']);
    });
    it('sem cenaId usa a cena ativa, e por fim default', () => {
        expect(enviarPing({ x: 1, y: 1 }).cenaId).toBe('cenaX');
        _reiniciarPing();
        h.estado.cenario = null;
        expect(enviarPing({ x: 1, y: 1 }).cenaId).toBe('default');
    });
    it('segunda chamada dentro de 1,5 s: null e sem gravar', () => {
        expect(enviarPing({ x: 1, y: 1 })).not.toBeNull();
        vi.advanceTimersByTime(1499);
        expect(enviarPing({ x: 2, y: 2 })).toBeNull();
        expect(h.salvar).toHaveBeenCalledTimes(1);
        vi.advanceTimersByTime(1);
        expect(enviarPing({ x: 2, y: 2 })).not.toBeNull();
        expect(h.salvar).toHaveBeenCalledTimes(2);
    });
    it('sem nome: null e sem gravar (e não consome o intervalo)', () => {
        h.estado.meuNome = '';
        expect(enviarPing({ x: 1, y: 1 })).toBeNull();
        h.estado.meuNome = undefined;
        expect(enviarPing({ x: 1, y: 1 })).toBeNull();
        expect(h.salvar).not.toHaveBeenCalled();
        h.estado.meuNome = 'Ana';
        expect(enviarPing({ x: 1, y: 1 })).not.toBeNull();
    });
    it('casa inválida: null e não consome o intervalo', () => {
        expect(enviarPing({ x: 'a', y: 1 })).toBeNull();
        expect(enviarPing()).toBeNull();
        expect(h.salvar).not.toHaveBeenCalled();
        expect(enviarPing({ x: 1, y: 1 })).not.toBeNull();
    });
    it('falha no salvar não estoura (rejeição engolida) ', async () => {
        h.salvar.mockRejectedValue(new Error('x'));
        expect(() => enviarPing({ x: 1, y: 1 })).not.toThrow();
        await vi.advanceTimersByTimeAsync(0);
    });
    it('salvar que lança de forma síncrona propaga (documenta o comportamento)', () => {
        h.salvar.mockImplementation(() => { throw new Error('sync'); });
        expect(() => enviarPing({ x: 1, y: 1 })).toThrow('sync');
    });
    it('_reiniciarPing libera de novo', () => {
        enviarPing({ x: 1, y: 1 });
        _reiniciarPing();
        expect(enviarPing({ x: 1, y: 1 })).not.toBeNull();
    });
});
