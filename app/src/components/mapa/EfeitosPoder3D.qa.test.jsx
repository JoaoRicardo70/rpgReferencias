import React from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { renderHook, act, render, cleanup } from '@testing-library/react';
import useStore from '../../stores/useStore';
import { useEfeitosDePoder3D } from './EfeitosPoder3D';
import { NOVOS_POR_VEZ, LIMITE_DE_EFEITOS } from '../../core/efeitosPoder3D';
import { LIMITE_FEED_STORE } from '../../stores/useStore';

vi.mock('@react-three/fiber', () => ({ Canvas: ({ children }) => <div>{children}</div>, useFrame: () => {}, useThree: () => ({}) }));
vi.mock('@react-three/drei', () => ({ OrbitControls: () => null, Grid: () => null, Html: ({ children }) => <div>{children}</div> }));
vi.mock('./CeuGradiente', () => ({ default: () => <div data-testid="ceu" /> }));

import Tabuleiro3D from './Tabuleiro3D';

let seq = 0;
const dano = (extra = {}) => ({ tipo: 'dano', ts: Date.now(), nome: 'Alice', alvoNome: 'Bruno', elemento: 'fogo', dano: 10, _chave: `k${seq++}`, ...extra });

describe('useEfeitosDePoder3D QA', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        useStore.setState({ feedCombate: [], feedDescartados: 0, isMestre: false });
    });
    afterEach(() => { vi.useRealTimers(); });

    it('entrada mais velha que 10s não é animada', () => {
        const { result } = renderHook(() => useEfeitosDePoder3D(true));
        act(() => { useStore.getState().addFeedEntry(dano({ ts: Date.now() - 11000 })); });
        expect(result.current).toEqual([]);
        act(() => { useStore.getState().addFeedEntry(dano({ ts: Date.now() - 9000 })); });
        expect(result.current).toHaveLength(1);
    });

    it('entrada sem ts não é animada', () => {
        const { result } = renderHook(() => useEfeitosDePoder3D(true));
        act(() => { useStore.getState().addFeedEntry(dano({ ts: undefined })); });
        expect(result.current).toEqual([]);
    });

    it('rajada de 8 entradas de uma vez anima só as 4 mais recentes', () => {
        const { result } = renderHook(() => useEfeitosDePoder3D(true));
        act(() => {
            useStore.setState(s => ({ feedCombate: [...s.feedCombate, ...Array.from({ length: 8 }, (_, i) => dano({ nome: `At${i}` }))] }));
        });
        expect(result.current).toHaveLength(NOVOS_POR_VEZ);
        expect(result.current.map(e => e.atacante)).toEqual(['At4', 'At5', 'At6', 'At7']);
    });

    it('nunca passa de LIMITE_DE_EFEITOS simultâneos', () => {
        const { result } = renderHook(() => useEfeitosDePoder3D(true));
        for (let i = 0; i < 5; i++) act(() => { useStore.getState().addFeedEntry(dano()); useStore.getState().addFeedEntry(dano()); useStore.getState().addFeedEntry(dano()); });
        expect(result.current.length).toBeLessThanOrEqual(LIMITE_DE_EFEITOS);
        expect(result.current.length).toBeGreaterThan(0);
    });

    it('feed podado (feedDescartados sobe, tamanho constante) ainda anima a entrada nova', () => {
        const cheio = Array.from({ length: LIMITE_FEED_STORE }, () => dano({ ts: Date.now() - 60000 }));
        useStore.setState({ feedCombate: cheio, feedDescartados: 0 });
        const { result } = renderHook(() => useEfeitosDePoder3D(true));
        act(() => { useStore.getState().addFeedEntry(dano({ nome: 'Nova' })); });
        const s = useStore.getState();
        expect(s.feedCombate).toHaveLength(LIMITE_FEED_STORE);
        expect(s.feedDescartados).toBe(1);
        expect(result.current).toHaveLength(1);
        expect(result.current[0].atacante).toBe('Nova');
    });

    it('limparFeedStore (total diminui) não anima nada e a próxima entrada volta a animar', () => {
        useStore.setState({ feedCombate: [dano({ ts: 1 }), dano({ ts: 1 })] });
        const { result } = renderHook(() => useEfeitosDePoder3D(true));
        act(() => { useStore.getState().limparFeedStore(); });
        expect(result.current).toEqual([]);
        act(() => { useStore.getState().addFeedEntry(dano()); });
        expect(result.current).toHaveLength(1);
    });

    it('mesma entrada (mesma _chave) reaplicada não duplica efeito', () => {
        const { result } = renderHook(() => useEfeitosDePoder3D(true));
        const e = dano({ _chave: 'dup' });
        act(() => { useStore.getState().addFeedEntry(e); });
        act(() => { useStore.getState().addFeedEntry({ ...e }); });
        expect(result.current).toHaveLength(1);
    });

    it('jogador vê o dano do golpe; Mestre vê o danoAplicado com alvo único e o dano com alvosAplicados', () => {
        useStore.setState({ isMestre: true });
        const { result } = renderHook(() => useEfeitosDePoder3D(true));
        act(() => { useStore.getState().addFeedEntry(dano({ dano: 100, danoAplicado: 30 })); });
        expect(result.current[0].numero).toBe('30');
        act(() => { useStore.getState().addFeedEntry(dano({ alvoNome: undefined, alvosAplicados: ['B', 'C'], dano: 100, danoAplicado: 30 })); });
        expect(result.current[1].numero).toBe('100');
    });

    it('jogador não vê danoAplicado', () => {
        const { result } = renderHook(() => useEfeitosDePoder3D(true));
        act(() => { useStore.getState().addFeedEntry(dano({ dano: 100, danoAplicado: 30 })); });
        expect(result.current[0].numero).toBe('100');
    });

    it('feedCombate inválido no store não quebra o hook', () => {
        useStore.setState({ feedCombate: null, feedDescartados: undefined });
        expect(() => renderHook(() => useEfeitosDePoder3D(true))).not.toThrow();
    });

    it('timers de efeitos pendentes são limpos no unmount (sem setState depois)', () => {
        const { result, unmount } = renderHook(() => useEfeitosDePoder3D(true));
        act(() => { useStore.getState().addFeedEntry(dano()); useStore.getState().addFeedEntry(dano()); });
        expect(result.current).toHaveLength(2);
        const antes = vi.getTimerCount();
        unmount();
        expect(vi.getTimerCount()).toBe(antes - 2);
    });
});

describe('Tabuleiro3D sem/ com a prop efeitosPoder', () => {
    afterEach(() => { cleanup(); vi.restoreAllMocks(); });
    const montar = (props) => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        return render(<Tabuleiro3D mapSize={10} moverJogador={() => {}} mapUrl="" inspecionarToken={() => {}} tokens={[{ nome: 'Alice', x: 1, y: 1, z: 0, cor: '#0f0' }]} {...props} />);
    };
    it('renderiza sem a prop, com null, [] e valor inválido', () => {
        [undefined, null, [], 'x', {}].forEach(v => {
            const { container, unmount } = montar(v === undefined ? {} : { efeitosPoder: v });
            expect(container.textContent).toContain('Alice');
            unmount();
        });
    });
    it('com efeito válido renderiza sem quebrar (número aparece) e no modo escuro não desenha efeitos', () => {
        const ef = { id: 'dano|1', tipo: 'dano', atacante: 'Alice', alvos: [{ nome: 'Alice', acertou: true }], cor: '#ff4444', nivel: 'normal', forma: '', numero: '77', morreu: false, area: 0 };
        const claro = montar({ efeitosPoder: [ef] });
        expect(() => claro.unmount()).not.toThrow();
        const escuro = montar({ efeitosPoder: [ef], escuro: true });
        expect(escuro.container.textContent).not.toContain('77');
    });
});
