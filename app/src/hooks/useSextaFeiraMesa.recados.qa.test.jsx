import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';

const m = vi.hoisted(() => ({ escutas: [], notificar: vi.fn() }));
vi.mock('firebase/database', () => ({
    ref: vi.fn((db, path) => path), query: vi.fn((r) => r), limitToLast: vi.fn(),
    onValue: vi.fn(() => vi.fn()), set: vi.fn(() => Promise.resolve()),
}));
vi.mock('../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('../services/recadosSexta', () => ({
    escutarRecados: vi.fn((mesa, nome, cb) => { const e = { mesa, nome, cb, parar: vi.fn() }; m.escutas.push(e); return e.parar; }),
}));
vi.mock('../services/notificacoes', () => ({ notificar: m.notificar }));

import useSextaFeiraMesa from './useSextaFeiraMesa';
import useStore from '../stores/useStore';

const R = (id, extra = {}) => ({ id, de: 'Bia', para: 'Ana', texto: `t-${id}`, persona: 'sexta', em: 1, ...extra });
const ids = () => useStore.getState().sextaRecados.map(r => r.id);

beforeEach(() => {
    m.escutas.length = 0; m.notificar.mockReset();
    localStorage.clear();
    useStore.setState({ mesaId: 'M1', meuNome: 'Ana', isMestre: false, sextaRecados: [] });
});
afterEach(() => cleanup());

describe('useSextaFeiraMesa - recados', () => {
    it('escuta o proprio no e poe a lista no store', () => {
        renderHook(() => useSextaFeiraMesa());
        expect(m.escutas).toHaveLength(1);
        expect(m.escutas[0]).toMatchObject({ mesa: 'M1', nome: 'Ana' });
        act(() => m.escutas[0].cb([R('a'), R('b')]));
        expect(ids()).toEqual(['a', 'b']);
        act(() => m.escutas[0].cb([]));
        expect(ids()).toEqual([]);
    });
    it('notifica uma vez por id novo, com a persona e a preferencia', () => {
        renderHook(() => useSextaFeiraMesa());
        act(() => m.escutas[0].cb([R('a')]));
        act(() => m.escutas[0].cb([R('a')]));
        act(() => m.escutas[0].cb([R('a'), R('b', { persona: 'bb', texto: 'x'.repeat(300) })]));
        expect(m.notificar).toHaveBeenCalledTimes(2);
        expect(m.notificar.mock.calls[0][0]).toMatchObject({ titulo: '📨 Recado de Bia', tag: 'recado-a', preferencia: 'notificarRecados' });
        expect(m.notificar.mock.calls[0][0].corpo).toMatch(/: t-a$/);
        expect(m.notificar.mock.calls[1][0].corpo).toMatch(/^BB.*: x/);
        expect(m.notificar.mock.calls[1][0].corpo.length).toBeLessThanOrEqual(140);
    });
    it('trocar de mesa/personagem limpa a lista e para a escuta anterior; unmount para', () => {
        const { unmount } = renderHook(() => useSextaFeiraMesa());
        act(() => m.escutas[0].cb([R('a')]));
        act(() => useStore.setState({ mesaId: 'M2' }));
        expect(m.escutas[0].parar).toHaveBeenCalled();
        expect(ids()).toEqual([]);
        expect(m.escutas[1]).toMatchObject({ mesa: 'M2', nome: 'Ana' });
        act(() => useStore.setState({ meuNome: 'Caio' }));
        expect(m.escutas[1].parar).toHaveBeenCalled();
        unmount();
        expect(m.escutas[2].parar).toHaveBeenCalled();
    });
    it.each([[{ mesaId: '' }], [{ meuNome: '' }]])('sem %j nao escuta e zera a lista', (s) => {
        useStore.setState({ sextaRecados: [R('velho')], ...s });
        renderHook(() => useSextaFeiraMesa());
        expect(m.escutas).toHaveLength(0);
        expect(ids()).toEqual([]);
    });
});
