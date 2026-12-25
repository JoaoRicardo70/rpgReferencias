import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, cleanup } from '@testing-library/react';
import useStore from '../stores/useStore';
import useArquivoSingularidade from './useArquivoSingularidade';
import * as sync from '../services/firebase-sync';
import { MARCA_FANTASMA } from '../core/ilusoes';
import { JANELA_GOLPES_MS } from '../core/golpesNaLuta';

vi.mock('../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarCamposPersonagem: vi.fn(),
    enviarParaFeed: vi.fn(),
    chaveAgoraDoFeed: vi.fn(() => 'k0100'),
}));

const caps = (...nomes) => nomes.map((n, i) => ({ tipo: 'poder', id: `p${i}`, nome: n, categoria: 'habilidade' }));
const dano = (chave, extra = {}) => ({ tipo: 'dano', _chave: chave, ts: Date.now() - 1000, nome: 'Goku', capacidadesUsadas: caps('Instinto Superior'), ...extra });
const natsu = (extra = {}) => ({ iniciativa: 5, hierarquia: { singularidade: '0', singularidadeAcesso: 10 }, poderes: [], ...extra });

const montar = (estado = {}) => {
    useStore.setState({ meuNome: 'Natsu', minhaFicha: natsu(), personagens: {}, feedCombate: [], isMestre: false, ...estado });
    return renderHook(() => useArquivoSingularidade());
};
const ficha = () => useStore.getState().minhaFicha;
const marco = () => ficha().singularidade && ficha().singularidade.marcoVisto;
const arquivo = () => (ficha().singularidade && ficha().singularidade.arquivo) || [];
const feed = (...novos) => act(() => { useStore.setState({ feedCombate: [...useStore.getState().feedCombate, ...novos] }); });

beforeEach(() => { vi.clearAllMocks(); sync.chaveAgoraDoFeed.mockReturnValue('k0100'); });
afterEach(() => cleanup());

describe('useArquivoSingularidade', () => {
    it('sem marco, grava chaveAgoraDoFeed e não lê golpes antigos', () => {
        montar({ feedCombate: [dano('k0050')] });
        expect(marco()).toBe('k0100');
        expect(arquivo()).toHaveLength(0);
        expect(sync.salvarFichaSilencioso).toHaveBeenCalledTimes(1);
    });
    it('sem chave do Feed (offline) não grava nada', () => {
        sync.chaveAgoraDoFeed.mockReturnValue('');
        montar();
        expect(marco()).toBeUndefined();
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('golpe novo de outro com capacidadesUsadas vira pendente e o marco avança', () => {
        montar();
        feed(dano('k0200', { capacidadesUsadas: caps('Instinto Superior', 'Portões') }));
        expect(marco()).toBe('k0200');
        expect(arquivo().map(e => [e.nome, e.estado, e.dono, e.origem])).toEqual([
            ['Instinto Superior', 'pendente', 'Goku', 'visto'],
            ['Portões', 'pendente', 'Goku', 'visto'],
        ]);
    });
    it('não regrava em loop (renders e cópias iguais)', () => {
        const { rerender } = montar();
        feed(dano('k0200'));
        const chamadas = sync.salvarFichaSilencioso.mock.calls.length;
        rerender(); rerender();
        act(() => { useStore.setState({ personagens: { X: {} } }); });
        expect(sync.salvarFichaSilencioso.mock.calls.length).toBe(chamadas);
        expect(arquivo()).toHaveLength(1);
    });
    it('o mesmo golpe repetido no Feed não duplica a entrada', () => {
        montar();
        feed(dano('k0200'));
        feed(dano('k0300'));
        expect(marco()).toBe('k0300');
        expect(arquivo()).toHaveLength(1);
    });
    it('cópia antiga da ficha (marco velho) não faz ler de novo e devolve o marco certo', () => {
        montar();
        feed(dano('k0200'));
        const velha = { ...ficha(), singularidade: { arquivo: [], marcoVisto: 'k0100' } };
        act(() => { useStore.setState({ minhaFicha: velha }); });
        expect(marco()).toBe('k0200');
        expect(arquivo()).toHaveLength(0);
    });
    it('ignora o próprio golpe, privado, sem capacidades, golpe velho e nome fantasma', () => {
        montar();
        feed(
            dano('k0200', { nome: 'Natsu' }),
            dano('k0210', { privado: true }),
            dano('k0220', { capacidadesUsadas: [] }),
            dano('k0230', { ts: Date.now() - JANELA_GOLPES_MS - 5000 }),
            dano('k0240', { nome: `Goku${MARCA_FANTASMA}` }),
        );
        expect(arquivo()).toHaveLength(0);
        expect(marco()).toBe('k0240'); // os lidos (mesmo descartados) avançam o marco
    });
    it('dono gravado sanitizado', () => {
        montar();
        feed(dano('k0200', { nome: 'Go.ku' }));
        expect(arquivo()[0].dono).toBe('Go_ku');
    });
    it('capacidade inválida na lista é ignorada', () => {
        montar();
        feed(dano('k0200', { capacidadesUsadas: [null, 'texto', { tipo: 'tecnica', id: 't', nome: 'Kamehameha' }] }));
        expect(arquivo().map(e => [e.nome, e.tipo])).toEqual([['Kamehameha', 'tecnica']]);
    });
    it('fora da luta limpa o marco', () => {
        montar({ minhaFicha: natsu({ singularidade: { marcoVisto: 'k0090' } }) });
        expect(marco()).toBe('k0090');
        act(() => { useStore.setState({ minhaFicha: { ...ficha(), iniciativa: 0 } }); });
        expect(ficha().singularidade).toBeDefined();
        expect(marco()).toBeUndefined();
        // Fora da luta, golpes novos não entram
        feed(dano('k0500'));
        expect(arquivo()).toHaveLength(0);
    });
    it('fora da luta e sem marco não grava nada', () => {
        montar({ minhaFicha: natsu({ iniciativa: 0 }) });
        feed(dano('k0200'));
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('ficha sem Grau 0 não faz nada', () => {
        montar({ minhaFicha: natsu({ hierarquia: { singularidade: '1' } }) });
        feed(dano('k0200'));
        expect(ficha().singularidade).toBeUndefined();
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(sync.chaveAgoraDoFeed).not.toHaveBeenCalled();
    });
    it('sem nome ou sem ficha não faz nada', () => {
        montar({ meuNome: '' });
        feed(dano('k0200'));
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
    });
});
