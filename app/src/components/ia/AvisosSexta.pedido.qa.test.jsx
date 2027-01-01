// QA: botão de um aviso → conversa (mesmos mocks de AIFormContext.comandos.test.jsx).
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

const montar = () => renderHook(() => useAIForm(), { wrapper: ({ children }) => <AIFormProvider>{children}</AIFormProvider> });
const PREF = 'rpgSextaFeira_preferencias';
const preferir = (p) => localStorage.setItem(PREF, JSON.stringify(p));
const enviar = async (texto, result = montar().result) => {
    await act(async () => { await result.current.enviarMensagem(texto); });
    return result;
};
const ultima = (r) => r.current.historico[r.current.historico.length - 1];
beforeEach(() => {
    limparCacheReferencia();
    localStorage.clear();
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    chamarGemini.mockReset().mockResolvedValue('resposta da IA');
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    useStore.setState({
        meuNome: 'Ana', minhaFicha: { vida: { base: 10000000, atual: 5000000 }, poderes: [{ id: 1, nome: 'Fênix Verde', categoria: 'forma', ativa: false, efeitos: [] }] }, isMestre: false, mesaId: 'M1',
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, sextaFeiraMemoria: {}, personagens: { Bruno: {} },
        loreCapitulosPresente: [], loreCapitulosFuturo: [], mapaSexta: null, acoesSextaMapa: null,
    });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const so = () => preferir({ soLocal: true });
const pedir = async (texto) => { await act(async () => { useStore.getState().pedirParaSexta(texto); }); };
const gaveta = () => renderHook(() => useAIForm(), { wrapper: ({ children }) => <AIFormProvider local="gaveta">{children}</AIFormProvider> });
const meus = (r) => r.current.historico.filter(m => m.role === 'user' || m.autor === 'user' || /Como estou/.test(m.texto || ''));
const assentar = () => act(async () => { await new Promise(res => setTimeout(res, 20)); });

describe('botão do aviso → conversa', () => {
    beforeEach(() => { preferir({ soLocal: true }); useStore.setState({ abaAtiva: 'aba-Ficha Def', sextaGavetaAberta: false, sextaPedido: null }); });
    const contar = (r) => r.current.historico.filter(m => m.texto === 'Como estou?').length;

    it('abre a gaveta, manda uma vez e não repete ao fechar e reabrir', async () => {
        await pedir('Como estou?');
        expect(useStore.getState().sextaGavetaAberta).toBe(true);
        const r = gaveta();
        await assentar();
        expect(useStore.getState().sextaPedido).toBeNull();
        expect(contar(r.result)).toBe(1);
        await act(async () => { useStore.getState().setSextaGavetaAberta(false); });
        await act(async () => { useStore.getState().setSextaGavetaAberta(true); });
        await assentar();
        expect(contar(r.result)).toBe(1);
        expect(meus(r.result).length).toBeGreaterThan(0);
    });
    it('pedido com mais de 30 s é descartado', async () => {
        useStore.setState({ sextaGavetaAberta: true, sextaPedido: { texto: 'Como estou?', em: Date.now() - 30001 } });
        const r = gaveta();
        await assentar();
        expect(useStore.getState().sextaPedido).toBeNull();
        expect(contar(r.result)).toBe(0);
    });
    it('pedido com 29 s ainda vai', async () => {
        useStore.setState({ sextaGavetaAberta: true, sextaPedido: { texto: 'Como estou?', em: Date.now() - 29000 } });
        const r = gaveta();
        await assentar();
        expect(contar(r.result)).toBe(1);
    });
    it('gaveta fechada (escondida) não envia; ao abrir, envia', async () => {
        const r = gaveta();
        await assentar();
        await act(async () => { useStore.setState({ sextaPedido: { texto: 'Como estou?', em: Date.now() } }); });
        await assentar();
        expect(contar(r.result)).toBe(0);
        expect(useStore.getState().sextaPedido).not.toBeNull();
        await act(async () => { useStore.getState().setSextaGavetaAberta(true); });
        await assentar();
        expect(contar(r.result)).toBe(1);
    });
    it('na aba Oráculo não abre gaveta', async () => {
        useStore.setState({ abaAtiva: 'aba-oraculo' });
        await pedir('Como estou?');
        expect(useStore.getState()).toMatchObject({ sextaGavetaAberta: false, sextaPedido: { texto: 'Como estou?' } });
        const r = montar();
        await assentar();
        expect(contar(r.result)).toBe(1);
        expect(useStore.getState().sextaGavetaAberta).toBe(false);
    });
    it('pedido vazio não faz nada', async () => {
        await pedir('');
        await pedir(undefined);
        expect(useStore.getState()).toMatchObject({ sextaGavetaAberta: false, sextaPedido: null });
    });
    it('"só avisa o importante" vale mesmo com o contexto da mesa desligado', async () => {
        preferir({ soLocal: true, mesa: false });
        const r = await enviar('para de me avisar');
        expect(ultima(r).texto).toContain('Parei de avisar');
        expect(JSON.parse(localStorage.getItem('rpg_config')).avisosSexta).toBe('nada');
        expect(chamarGemini).not.toHaveBeenCalled();
    });
});
