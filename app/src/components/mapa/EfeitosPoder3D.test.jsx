import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import useStore from '../../stores/useStore';
import { useEfeitosDePoder3D } from './EfeitosPoder3D';
import { duracaoTotal } from '../../core/efeitosPoder3D';

const dano = (extra = {}) => ({ tipo: 'dano', ts: Date.now(), nome: 'Alice', alvoNome: 'Bruno', elemento: 'fogo', dano: 10, ...extra });

describe('useEfeitosDePoder3D', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        useStore.setState({ feedCombate: [], feedDescartados: 0, isMestre: false });
    });
    afterEach(() => { vi.useRealTimers(); });

    it('o que já estava no feed ao montar não é animado', () => {
        useStore.setState({ feedCombate: [dano()] });
        const { result } = renderHook(() => useEfeitosDePoder3D(true));
        expect(result.current).toEqual([]);
    });

    it('golpe novo vira efeito e sai da tela depois da duração', () => {
        const { result } = renderHook(() => useEfeitosDePoder3D(true));
        act(() => { useStore.getState().addFeedEntry(dano({ ts: Date.now() })); });
        expect(result.current).toHaveLength(1);
        expect(result.current[0]).toMatchObject({ tipo: 'dano', atacante: 'Alice', cor: '#ff4444' });
        act(() => { vi.advanceTimersByTime(duracaoTotal(result.current[0]) * 1000 + 10); });
        expect(result.current).toEqual([]);
    });

    it('entradas que não são golpe não viram efeito', () => {
        const { result } = renderHook(() => useEfeitosDePoder3D(true));
        act(() => { useStore.getState().addFeedEntry({ tipo: 'sistema', ts: Date.now(), nome: 'SISTEMA', texto: 'oi' }); });
        expect(result.current).toEqual([]);
    });

    it('desligado (2D ou Cego) não mostra nada e não anima o que passou enquanto estava desligado', () => {
        const { result, rerender } = renderHook(({ ativo }) => useEfeitosDePoder3D(ativo), { initialProps: { ativo: false } });
        act(() => { useStore.getState().addFeedEntry(dano()); });
        expect(result.current).toEqual([]);
        rerender({ ativo: true });
        expect(result.current).toEqual([]);
        act(() => { useStore.getState().addFeedEntry(dano({ ts: Date.now() + 1 })); });
        expect(result.current).toHaveLength(1);
        rerender({ ativo: false });
        expect(result.current).toEqual([]);
    });

    it('o Mestre vê o dano aplicado no alvo único', () => {
        useStore.setState({ isMestre: true });
        const { result } = renderHook(() => useEfeitosDePoder3D(true));
        act(() => { useStore.getState().addFeedEntry(dano({ dano: 100, danoAplicado: 40 })); });
        expect(result.current[0].numero).toBe('40');
    });

    it('desmontar limpa os timers', () => {
        const { result, unmount } = renderHook(() => useEfeitosDePoder3D(true));
        act(() => { useStore.getState().addFeedEntry(dano()); });
        expect(result.current).toHaveLength(1);
        const antes = vi.getTimerCount();
        unmount();
        expect(vi.getTimerCount()).toBe(antes - 1);
    });
});
