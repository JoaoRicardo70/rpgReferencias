import React from 'react';
import { renderHook, act, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import useStore from '../../stores/useStore';
import { useEfeitoArremessoAtivo, useAnimacaoArremesso, classesDoArremesso } from './FerramentasEstruturas';
import { VALIDADE_PEDIDO_MS } from './useArremessoAutomatico';

vi.mock('../../services/firebase-sync', async (original) => ({ ...(await original()), salvarCaminhosDoCenario: vi.fn(() => Promise.resolve(true)) }));
vi.mock('./MapaFormContext', () => ({ MAP_SIZE: 8, urlSeguraParaCss: () => '', useMapaForm: () => ({}) }));

const efeito = (id, extra = {}) => ({ id, cenaId: 'default', ts: Date.now(), nome: 'Bruno', destino: [8, 0, 0], rota: [[3, 0], [4, 0]], quebradas: [[4, 0]], impacto: [6, 0], ...extra });
const definir = (e) => act(() => { useStore.setState({ cenario: { ativa: 'default', ...(e ? { efeitoArremesso: e } : {}) } }); });

beforeEach(() => { vi.useFakeTimers(); useStore.setState({ cenario: {} }); });
afterEach(() => { cleanup(); vi.useRealTimers(); useStore.setState({ cenario: {} }); });

describe('useEfeitoArremessoAtivo', () => {
    it('sem efeito -> null', () => {
        const { result } = renderHook(() => useEfeitoArremessoAtivo('default'));
        expect(result.current).toBeNull();
    });
    it('efeito já existente ao montar não é reencenado', () => {
        definir(efeito('a'));
        const { result } = renderHook(() => useEfeitoArremessoAtivo('default'));
        expect(result.current).toBeNull();
    });
    it('efeito novo da cena: ativo por 2,5 s e depois null', () => {
        const { result } = renderHook(() => useEfeitoArremessoAtivo('default'));
        const e = efeito('b');
        definir(e);
        expect(result.current).toMatchObject({ id: 'b', nome: 'Bruno', destino: [8, 0, 0] });
        act(() => { vi.advanceTimersByTime(2499); });
        expect(result.current).not.toBeNull();
        act(() => { vi.advanceTimersByTime(2); });
        expect(result.current).toBeNull();
    });
    it('efeito de outra cena -> null', () => {
        const { result } = renderHook(() => useEfeitoArremessoAtivo('default'));
        definir(efeito('c', { cenaId: 'outra' }));
        expect(result.current).toBeNull();
    });
    it('trocar de cena visualizada durante a animação muda o resultado', () => {
        const { result, rerender } = renderHook(({ cena }) => useEfeitoArremessoAtivo(cena), { initialProps: { cena: 'default' } });
        definir(efeito('d'));
        expect(result.current).not.toBeNull();
        rerender({ cena: 'outra' });
        expect(result.current).toBeNull();
    });
    it('efeito velho (mais antigo que a validade) é ignorado', () => {
        const { result } = renderHook(() => useEfeitoArremessoAtivo('default'));
        definir(efeito('e', { ts: Date.now() - VALIDADE_PEDIDO_MS - 5000 }));
        expect(result.current).toBeNull();
    });
    it('efeito sem ts é ignorado (ts 0)', () => {
        const { result } = renderHook(() => useEfeitoArremessoAtivo('default'));
        definir(efeito('f', { ts: undefined }));
        expect(result.current).toBeNull();
    });
    it('ts no futuro além da folga também é ignorado; dentro da folga vale', () => {
        const { result } = renderHook(() => useEfeitoArremessoAtivo('default'));
        definir(efeito('g', { ts: Date.now() + VALIDADE_PEDIDO_MS + 5000 }));
        expect(result.current).toBeNull();
        definir(efeito('h', { ts: Date.now() + 30000 }));
        expect(result.current).not.toBeNull();
    });
    it('atualização do cenário com o mesmo id não cancela o fim da animação nem reencena', () => {
        const { result } = renderHook(() => useEfeitoArremessoAtivo('default'));
        definir(efeito('i'));
        act(() => { vi.advanceTimersByTime(1000); });
        definir({ ...efeito('i'), quebradas: [[4, 0]] }); // novo objeto, mesmo id
        expect(result.current).not.toBeNull();
        act(() => { vi.advanceTimersByTime(1600); });
        expect(result.current).toBeNull(); // 2,6 s desde o início
    });
    it('novo efeito durante o anterior substitui', () => {
        const { result } = renderHook(() => useEfeitoArremessoAtivo('default'));
        definir(efeito('j'));
        act(() => { vi.advanceTimersByTime(1000); });
        definir(efeito('k', { nome: 'Carla' }));
        expect(result.current.id).toBe('k');
    });
    it('efeito removido do cenário durante a animação não explode', () => {
        // Obs. (pré-existente): o cleanup do efeito cancela o timer quando o id some, então `ativo` fica preso até o próximo arremesso.
        const { result } = renderHook(() => useEfeitoArremessoAtivo('default'));
        definir(efeito('l'));
        definir(null);
        expect(() => act(() => { vi.advanceTimersByTime(3000); })).not.toThrow();
        expect(() => result.current).not.toThrow();
    });
    it('desmontar cancela o timer sem erro', () => {
        const { unmount } = renderHook(() => useEfeitoArremessoAtivo('default'));
        definir(efeito('m'));
        unmount();
        expect(() => vi.advanceTimersByTime(3000)).not.toThrow();
    });
});

describe('classesDoArremesso', () => {
    it('null -> função que devolve string vazia', () => {
        const f = classesDoArremesso(null);
        expect(f(1, 1)).toBe('');
        expect(classesDoArremesso(undefined)(0, 0)).toBe('');
    });
    it('rastro, impacto e quebra, com prioridade quebra > impacto > rastro', () => {
        const f = classesDoArremesso({ rota: [[3, 0], [4, 0], [6, 0]], quebradas: [[4, 0]], impacto: [6, 0] });
        expect(f(3, 0)).toBe(' arr-anim-rastro');
        expect(f(4, 0)).toBe(' arr-anim-quebra');
        expect(f(6, 0)).toBe(' arr-anim-impacto');
        expect(f(9, 9)).toBe('');
    });
    it('campos ausentes não quebram; impacto só ou quebradas só', () => {
        expect(classesDoArremesso({})(1, 1)).toBe('');
        expect(classesDoArremesso({ impacto: [2, 2] })(2, 2)).toBe(' arr-anim-impacto');
        expect(classesDoArremesso({ quebradas: [[0, 0]] })(0, 0)).toBe(' arr-anim-quebra');
    });
    it('os campos novos (nome/destino) não mudam as classes do 2D', () => {
        const base = { rota: [[3, 0]], quebradas: [], impacto: null };
        const a = classesDoArremesso(base); const b = classesDoArremesso({ ...base, nome: 'Bruno', destino: [3, 0, 0] });
        expect(a(3, 0)).toBe(b(3, 0));
    });
});

describe('useAnimacaoArremesso (2D) continua funcionando', () => {
    it('devolve função de classes: vazia sem efeito, com classes durante a animação', () => {
        const { result } = renderHook(() => useAnimacaoArremesso('default'));
        expect(result.current(3, 0)).toBe('');
        definir(efeito('n'));
        expect(result.current(3, 0)).toBe(' arr-anim-rastro');
        expect(result.current(4, 0)).toBe(' arr-anim-quebra');
        expect(result.current(6, 0)).toBe(' arr-anim-impacto');
        act(() => { vi.advanceTimersByTime(2600); });
        expect(result.current(3, 0)).toBe('');
    });
    it('outra cena: sempre vazia', () => {
        const { result } = renderHook(() => useAnimacaoArremesso('outra'));
        definir(efeito('o'));
        expect(result.current(3, 0)).toBe('');
    });
});
