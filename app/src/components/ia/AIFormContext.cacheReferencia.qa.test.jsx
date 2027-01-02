import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderHook, act, cleanup } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn(), listarModelosGemini: vi.fn() }));
vi.mock('../../services/sextaFeiraDados', () => ({
    LIMITE_MENSAGENS_CHAT_SALVAS: 60,
    carregarChat: vi.fn(), salvarChat: vi.fn(),
    carregarEventosFeedDesde: vi.fn(), carregarTranscricoesDesde: vi.fn(),
    memorizarFato: vi.fn(), apagarFato: vi.fn(),
    lerUltimoResumoEm: vi.fn(), gravarUltimoResumoEm: vi.fn(),
    lerFichaReferencia: vi.fn(), guardarFichaReferencia: vi.fn(), apagarFichaReferencia: vi.fn(),
}));

import { AIFormProvider, useAIForm, limparCacheReferencia } from './AIFormContext';
import useStore from '../../stores/useStore';
import * as dados from '../../services/sextaFeiraDados';
import { chamarGemini } from '../../services/sextaFeiraIA';
import { VALIDADE_CACHE_REFERENCIA_MS } from '../../core/fichaReferencia';

const montar = () => renderHook(() => useAIForm(), { wrapper: ({ children }) => <AIFormProvider>{children}</AIFormProvider> });
const UM = { texto: '# A\nx' };
const DOIS = { texto: '# A\nx\n# B\ny' };

// Envia uma mensagem e devolve o executor de ferramentas entregue ao Gemini.
async function ferramentas(result) {
    await act(async () => { await result.current.enviarMensagem('o reino caiu'); });
    return chamarGemini.mock.calls.at(-1)[0].ferramentas.executar;
}
const ler = (executar) => executar('ler_ficha_referencia', {});

let agora;
beforeEach(() => {
    limparCacheReferencia();
    localStorage.clear();
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    chamarGemini.mockReset().mockResolvedValue('r');
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.guardarFichaReferencia.mockResolvedValue();
    dados.apagarFichaReferencia.mockResolvedValue();
    dados.lerFichaReferencia.mockResolvedValue(UM);
    agora = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => agora);
    useStore.setState({
        meuNome: 'Ana', minhaFicha: {}, isMestre: false, mesaId: 'M1', sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' },
        sextaFeiraMemoria: {}, personagens: {}, loreCapitulosPresente: [], loreCapitulosFuturo: [],
    });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('cache da ficha de referência', () => {
    it('não baixa de novo dentro da validade; baixa depois dela', async () => {
        const { result } = montar();
        const ex = await ferramentas(result);
        expect(await ler(ex)).toMatchObject({ total: 1 });
        dados.lerFichaReferencia.mockResolvedValue(DOIS);
        agora += VALIDADE_CACHE_REFERENCIA_MS - 1;
        expect(await ler(ex)).toMatchObject({ total: 1 });
        expect(dados.lerFichaReferencia).toHaveBeenCalledTimes(1);
        agora += 1;
        expect(await ler(ex)).toMatchObject({ total: 2 });
        expect(dados.lerFichaReferencia).toHaveBeenCalledTimes(2);
    });
    it('é compartilhado entre provedores; guardar num vale no outro sem baixar', async () => {
        const a = montar();
        const b = montar();
        const ex = await ferramentas(a.result);
        await ler(ex);
        await act(async () => { await b.result.current.guardarReferencia('Ana', DOIS.texto); });
        expect(await ler(ex)).toMatchObject({ total: 2 });
        expect(dados.lerFichaReferencia).toHaveBeenCalledTimes(1);
    });
    it('remover limpa a cópia', async () => {
        const { result } = montar();
        const ex = await ferramentas(result);
        await ler(ex);
        dados.lerFichaReferencia.mockResolvedValue(null);
        await act(async () => { await result.current.removerReferencia('Ana'); });
        expect((await ler(ex)).total).toBeUndefined();
        expect(dados.lerFichaReferencia).toHaveBeenCalledTimes(2);
    });
    it('carregarReferencia sempre busca e atualiza a cópia (inclusive quando a ficha sumiu)', async () => {
        const { result } = montar();
        const ex = await ferramentas(result);
        await ler(ex);
        dados.lerFichaReferencia.mockResolvedValue(DOIS);
        await result.current.carregarReferencia('Ana');
        await result.current.carregarReferencia('Ana');
        expect(dados.lerFichaReferencia).toHaveBeenCalledTimes(3);
        expect(await ler(ex)).toMatchObject({ total: 2 });
        expect(dados.lerFichaReferencia).toHaveBeenCalledTimes(3);
        dados.lerFichaReferencia.mockResolvedValue(null);
        await result.current.carregarReferencia('Ana');
        await ler(ex);
        expect(dados.lerFichaReferencia).toHaveBeenCalledTimes(5);
    });
    it('outra mesa não reaproveita a cópia; falha de rede não fica guardada', async () => {
        const { result } = montar();
        dados.lerFichaReferencia.mockRejectedValueOnce(new Error('rede'));
        const ex = await ferramentas(result);
        await ler(ex).catch(() => {});
        expect(await ler(ex)).toMatchObject({ total: 1 });
        expect(dados.lerFichaReferencia).toHaveBeenCalledTimes(2);
        await act(async () => { useStore.setState({ mesaId: 'M2' }); });
        await ler(await ferramentas(result));
        expect(dados.lerFichaReferencia).toHaveBeenLastCalledWith('M2', 'Ana');
        expect(dados.lerFichaReferencia).toHaveBeenCalledTimes(3);
    });

    // Corrida: leitura em andamento que termina depois de guardar/apagar regrava a cópia velha por 10 min.
    it.each(['guardar', 'apagar'])('leitura atrasada não sobrescreve o que foi feito depois (%s)', async (acao) => {
        const { result } = montar();
        const ex = await ferramentas(result);
        let soltar;
        dados.lerFichaReferencia.mockReturnValueOnce(new Promise(r => { soltar = r; }));
        const atrasada = ler(ex);
        if (acao === 'guardar') await result.current.guardarReferencia('Ana', DOIS.texto);
        else await result.current.removerReferencia('Ana');
        soltar(UM);
        await atrasada;
        dados.lerFichaReferencia.mockResolvedValue(acao === 'guardar' ? DOIS : null);
        const depois = await ler(ex);
        if (acao === 'guardar') expect(depois.total).toBe(2);
        else expect(depois.total).toBeUndefined();
    });
});
