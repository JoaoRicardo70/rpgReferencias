import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import { onValue } from 'firebase/database';
import useStore from './useStore';
import { iniciarListenerCenario } from '../services/firebase-sync';
import useExpansoesDeDominio from '../hooks/useExpansoesDeDominio';

const banco = vi.hoisted(() => ({ db: {} }));
vi.mock('firebase/database', () => ({
    ref: vi.fn((db, path) => path), set: vi.fn(() => Promise.resolve()), update: vi.fn(() => Promise.resolve()), get: vi.fn(() => Promise.resolve({ val: () => null })),
    push: vi.fn(() => Promise.resolve()), remove: vi.fn(), onValue: vi.fn(() => () => {}), onChildAdded: vi.fn(() => () => {}),
    onDisconnect: vi.fn(() => ({ remove: () => Promise.resolve() })), limitToLast: vi.fn(), query: vi.fn(), runTransaction: vi.fn(() => Promise.resolve({ committed: true })),
    serverTimestamp: vi.fn(), off: vi.fn(), child: vi.fn(), orderByChild: vi.fn(), equalTo: vi.fn(),
}));
vi.mock('../services/firebase-config', () => ({ get db() { return banco.db; }, storage: null, auth: null }));

const st = () => useStore.getState();
const escutas = () => onValue.mock.calls.filter(c => /\/cenario$/.test(c[0]));

beforeEach(() => { vi.clearAllMocks(); banco.db = {}; st().setMesaId(''); });
afterEach(() => cleanup());

describe('esperandoCenario', () => {
    it('mudar de mesa liga; repetir a mesma mesa nao religa; sair desliga', () => {
        st().setMesaId('m1');
        expect(st().esperandoCenario).toBe(true);
        st().setEsperandoCenario(false);
        st().setMesaId('m1');
        expect(st().esperandoCenario).toBe(false);
        st().setMesaId('m2');
        expect(st().esperandoCenario).toBe(true);
        st().setMesaId('');
        expect(st().esperandoCenario).toBe(false);
    });
    it('chegada do cenario desliga (depois de entregar os dados)', () => {
        st().setMesaId('m1');
        const vistos = [];
        iniciarListenerCenario(() => vistos.push(st().esperandoCenario));
        expect(st().esperandoCenario).toBe(true);
        act(() => { escutas()[0][1]({ val: () => ({ ativa: 'c1' }) }); });
        expect(vistos).toEqual([true]);
        expect(st().esperandoCenario).toBe(false);
    });
    it('mesa sem cenario gravado tambem desliga', () => {
        st().setMesaId('m1');
        iniciarListenerCenario(() => {});
        act(() => { escutas()[0][1]({ val: () => null }); });
        expect(st().esperandoCenario).toBe(false);
    });
    it('eco atrasado da mesa anterior nao desliga a espera da nova', () => {
        st().setMesaId('m1');
        iniciarListenerCenario(() => {});
        const antigo = escutas()[0][1];
        st().setMesaId('m2');
        act(() => { antigo({ val: () => ({ ativa: 'c1' }) }); });
        expect(st().esperandoCenario).toBe(true);
    });
    it('sem Firebase desliga na hora', () => {
        banco.db = null;
        st().setMesaId('m1');
        iniciarListenerCenario(() => {});
        expect(st().esperandoCenario).toBe(false);
    });
});

describe('useExpansoesDeDominio espera o cenario', () => {
    const aberta = { cenaId: 'c1', x: 0, y: 0, z: 0, raio: 10, abertaEm: 1, atingidos: ['Heroi'] };
    const item = { id: 'e1', nome: 'Dominio', categoria: 'expansao', ativa: true, expansao: { tipo: 'fechada', areaBase: 10 }, expansaoAtiva: aberta };
    it('nao desfaz a Expansao enquanto espera', () => {
        useStore.setState({ meuNome: 'Heroi', minhaFicha: { bio: {}, posicoes: { c1: { x: 0, y: 0, z: 0 } }, poderes: [item] }, personagens: {}, cenario: { ativa: 'default', lista: { default: {} } }, isMestre: false, avisosAcao: [], esperandoCenario: true });
        const { rerender } = renderHook(() => useExpansoesDeDominio());
        rerender();
        expect(st().minhaFicha.poderes[0].ativa).toBe(true);
        expect(st().minhaFicha.poderes[0].expansaoAtiva).toEqual(aberta);
        act(() => { useStore.setState({ cenario: { ativa: 'c1' }, esperandoCenario: false }); });
        expect(st().minhaFicha.poderes[0].ativa).toBe(true);
    });
});
