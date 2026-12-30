import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import useStore from '../stores/useStore';
import useArquivoSingularidade from './useArquivoSingularidade';
import * as sync from '../services/firebase-sync';
import { MARCA_FANTASMA } from '../core/ilusoes';

vi.mock('../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarCamposPersonagem: vi.fn(), enviarParaFeed: vi.fn(), chaveAgoraDoFeed: vi.fn(() => ''),
}));

const exp = (extra = {}) => ({ id: 'e1', nome: 'Vazio Infinito', categoria: 'expansao', expansao: { raio: 3 }, ativa: true, expansaoAtiva: { cenaId: 'default', x: 0, y: 0, raio: 3 }, ...extra });
const natsu = (extra = {}) => ({ hierarquia: { singularidade: '0', singularidadeAcesso: 0 }, poderes: [], posicao: { x: 1, y: 1 }, ...extra });
const gojo = { poderes: [exp()] };
const montar = (estado = {}) => {
    const aviso = vi.fn();
    useStore.setState({ meuNome: 'Natsu', minhaFicha: natsu(), personagens: { Gojo: gojo }, feedCombate: [], isMestre: false, cenario: { ativa: 'default' }, esperandoCenario: false, adicionarAviso: aviso, ...estado });
    return { aviso, ...renderHook(() => useArquivoSingularidade()) };
};
const arquivo = () => useStore.getState().minhaFicha.singularidade?.arquivo || [];
const set = (e) => act(() => { useStore.setState(e); });

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('useArquivoSingularidade — Expansões vistas', () => {
    it('grava uma vez, salva e avisa; mudanças na mesa não regravam', () => {
        const { aviso } = montar();
        expect(arquivo()).toEqual([expect.objectContaining({ nome: 'Vazio Infinito', dono: 'Gojo', estado: 'conhecido', vistaAberta: true })]);
        set({ personagens: { Gojo: { ...gojo } } });
        set({ minhaFicha: { ...useStore.getState().minhaFicha } });
        expect(arquivo()).toHaveLength(1);
        expect(sync.salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(aviso).toHaveBeenCalledTimes(1);
    });
    it('já conhecida de outra sessão: não salva de novo', () => {
        montar({ minhaFicha: natsu({ singularidade: { arquivo: [{ id: 'x', origem: 'visto', estado: 'conhecido', categoria: 'expansao', vistaAberta: true, tipo: 'poder', dono: 'Gojo', itemId: 'e1', nome: 'Vazio Infinito' }] } }) });
        expect(arquivo()).toHaveLength(1);
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('expansão aberta depois de montar é registrada', () => {
        montar({ personagens: {} });
        expect(arquivo()).toEqual([]);
        set({ personagens: { Gojo: gojo } });
        expect(arquivo()).toHaveLength(1);
    });
    it.each([
        ['ficha não é Grau 0', { minhaFicha: natsu({ hierarquia: { singularidade: '1' } }) }],
        ['cenário ainda carregando', { esperandoCenario: true }],
        ['dono fantasma de ilusão', { personagens: { [`Gojo${MARCA_FANTASMA}`]: gojo } }],
        ['cego que não percebe nada', { minhaFicha: natsu({ condicoes: [{ id: 'cego', stacks: 1 }] }) }],
        ['cego com ajuste "nada" do Mestre', { minhaFicha: natsu({ condicoes: [{ id: 'cego', stacks: 1 }] }), cenario: { ativa: 'default', percepcaoCegos: { Natsu: 'nada' } } }],
    ])('nada quando %s', (_, estado) => {
        montar(estado);
        expect(arquivo()).toEqual([]);
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('cego que percebe vultos ainda vê', () => {
        montar({ minhaFicha: natsu({ condicoes: [{ id: 'cego', stacks: 1 }] }), cenario: { ativa: 'default', percepcaoCegos: { Natsu: 'vultos' } } });
        expect(arquivo()).toHaveLength(1);
    });
    it('deixa de ser cego: registra a expansão que continua aberta', () => {
        montar({ minhaFicha: natsu({ condicoes: [{ id: 'cego', stacks: 1 }] }) });
        set({ minhaFicha: natsu() });
        expect(arquivo()).toHaveLength(1);
    });
});
