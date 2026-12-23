import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';

const listeners = {};
const escritas = vi.fn();

vi.mock('firebase/database', () => ({
    ref: vi.fn((db, path) => path),
    query: vi.fn((r) => r),
    limitToLast: vi.fn((n) => ({ limitToLast: n })),
    onValue: vi.fn((path, cb) => { listeners[path] = cb; return vi.fn(); }),
    set: (...args) => { escritas(...args); return Promise.resolve(); },
}));
vi.mock('../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));

import useSextaFeiraMesa from './useSextaFeiraMesa';
import useStore from '../stores/useStore';

const guardar = (nome, chave) => localStorage.setItem(`rpgSextaChave_${nome}`, JSON.stringify({ chaveGemini: chave }));
const evento = (key) => act(() => { window.dispatchEvent(new StorageEvent('storage', { key })); });
const pessoal = () => useStore.getState().sextaFeiraConfigPessoal;

beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    escritas.mockReset();
    Object.keys(listeners).forEach(k => delete listeners[k]);
    useStore.setState({ mesaId: 'M1', isMestre: false, souMestreReal: false, meuNome: 'Natsu', sextaFeiraConfigMesa: null, sextaFeiraConfigPessoal: null, sextaFeiraConfig: null });
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

describe('useSextaFeiraMesa - chave própria', () => {
    it('carrega a chave do nome ao montar e troca quando o nome muda', () => {
        guardar('Natsu', 'N'); guardar('Lucy', 'L');
        renderHook(() => useSextaFeiraMesa());
        expect(pessoal()).toEqual({ chaveGemini: 'N' });
        expect(useStore.getState().sextaFeiraConfig).toMatchObject({ chaveGemini: 'N', origemGemini: 'pessoal' });
        act(() => { useStore.setState({ meuNome: 'Lucy' }); });
        expect(pessoal()).toEqual({ chaveGemini: 'L' });
        act(() => { useStore.setState({ meuNome: 'Gray' }); });
        expect(pessoal()).toBeNull();
        expect(useStore.getState().sextaFeiraConfig).toBeNull();
    });
    it('storage: só reage à própria chave', () => {
        renderHook(() => useSextaFeiraMesa());
        guardar('Natsu', 'NOVA');
        evento('rpgSextaChave_Lucy');
        evento('outra');
        evento(null);
        expect(pessoal()).toBeNull();
        evento('rpgSextaChave_Natsu');
        expect(pessoal()).toEqual({ chaveGemini: 'NOVA' });
        localStorage.removeItem('rpgSextaChave_Natsu');
        evento('rpgSextaChave_Natsu');
        expect(pessoal()).toBeNull();
    });
    it('depois de trocar de nome o listener antigo saiu; no unmount sai o atual', () => {
        const add = vi.spyOn(window, 'addEventListener');
        const rem = vi.spyOn(window, 'removeEventListener');
        const { unmount } = renderHook(() => useSextaFeiraMesa());
        act(() => { useStore.setState({ meuNome: 'Lucy' }); });
        guardar('Natsu', 'N');
        evento('rpgSextaChave_Natsu');
        expect(pessoal()).toBeNull();
        unmount();
        const doTipo = (spy) => spy.mock.calls.filter(c => c[0] === 'storage').map(c => c[1]);
        expect(doTipo(add)).toHaveLength(2);
        expect(doTipo(rem)).toEqual(doTipo(add));
        guardar('Lucy', 'L');
        evento('rpgSextaChave_Lucy');
        expect(pessoal()).toBeNull();
    });
    it('config da mesa chegando ou saindo não apaga a chave própria nem a envia ao Firebase', () => {
        guardar('Natsu', 'SEGREDO');
        useStore.setState({ isMestre: true, souMestreReal: true });
        renderHook(() => useSextaFeiraMesa());
        act(() => listeners['mesas/M1/sextaFeira/config']({ val: () => ({ chaveGemini: 'MESA' }) }));
        expect(useStore.getState().sextaFeiraConfig.chaveGemini).toBe('SEGREDO');
        act(() => listeners['mesas/M1/sextaFeira/registros']({ val: () => null }));
        act(() => { vi.advanceTimersByTime(2000); });
        act(() => { useStore.setState({ mesaId: '' }); });
        expect(pessoal()).toEqual({ chaveGemini: 'SEGREDO' });
        expect(escritas).toHaveBeenCalled();
        expect(JSON.stringify(escritas.mock.calls)).not.toContain('SEGREDO');
    });
});
