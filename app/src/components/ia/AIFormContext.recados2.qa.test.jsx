import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderHook, act, cleanup } from '@testing-library/react';

const rec = vi.hoisted(() => ({ enviarRecado: vi.fn(), apagarRecados: vi.fn() }));
vi.mock('../../services/recadosSexta', () => rec);
vi.mock('../../services/notificacoes', () => ({ notificar: vi.fn() }));
vi.mock('firebase/database', () => ({ ref: vi.fn(), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn() }));
vi.mock('../../services/sextaFeiraDados', () => ({
    LIMITE_MENSAGENS_CHAT_SALVAS: 60,
    carregarChat: vi.fn(), salvarChat: vi.fn(),
    carregarEventosFeedDesde: vi.fn(), carregarTranscricoesDesde: vi.fn(),
    memorizarFato: vi.fn(), apagarFato: vi.fn(),
    lerUltimoResumoEm: vi.fn(), gravarUltimoResumoEm: vi.fn(),
}));

import { AIFormProvider, useAIForm } from './AIFormContext';
import useStore from '../../stores/useStore';
import { chamarGemini } from '../../services/sextaFeiraIA';
import * as dados from '../../services/sextaFeiraDados';
import { chaveFirebaseDoInstante } from '../../core/sextaFeiraSessao';

const wrapper = ({ children }) => <AIFormProvider>{children}</AIFormProvider>;
const montar = () => renderHook(() => useAIForm(), { wrapper });
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const avancar = (ms) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

const M = (role, texto) => ({ role, texto });
const chaveLocal = (mesa, nome) => `rpgSextaFeira_chat_${mesa}_${nome}`;
const lerLocal = (mesa, nome) => JSON.parse(localStorage.getItem(chaveLocal(mesa, nome)));

// Promise controlavel pra segurar o carregarChat
function adiado() { let res, rej; const p = new Promise((a, b) => { res = a; rej = b; }); return { p, res, rej }; }

const capitulos = [{ id: 1, titulo: 'Cap P', tierList: [], arcos: [{ id: 11, titulo: 'Arco P', texto: 't' }] }];

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    localStorage.clear();
    chamarGemini.mockReset();
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.carregarEventosFeedDesde.mockResolvedValue([]);
    dados.carregarTranscricoesDesde.mockResolvedValue([]);
    dados.memorizarFato.mockResolvedValue();
    dados.apagarFato.mockResolvedValue();
    dados.gravarUltimoResumoEm.mockResolvedValue();
    dados.lerUltimoResumoEm.mockResolvedValue(null);
    useStore.setState({
        meuNome: 'Ana', minhaFicha: { bio: { raca: 'Humano', classe: 'Guerreiro' } },
        isMestre: false, mesaId: 'M1', sextaFeiraConfig: { chaveGemini: 'K', modelo: 'mod' }, registrosCompartilhados: false,
        sextaFeiraMemoria: {},
        loreCapitulosPresente: capitulos, loreCapitulosFuturo: [],
        loreCapituloAtivoId: 1, loreArcoAtivoIdPresente: 11, loreCapFuturoAtivoId: null, loreArcoAtivoIdFuturo: null,
    });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

const R = (id, extra = {}) => ({ id, de: 'Bia', para: 'Ana', texto: `t-${id}`, persona: 'sexta', em: 1, ...extra });
const chegar = (lista) => act(() => { useStore.getState().setSextaRecados(lista); });
const doRecado = (r) => r.current.historico.filter(m => m.tipo === 'recado');

beforeEach(() => {
    rec.apagarRecados.mockReset();
    rec.apagarRecados.mockResolvedValue();
    useStore.setState({ sextaRecados: [] });
});

const naGaveta = ({ children }) => <AIFormProvider local="gaveta">{children}</AIFormProvider>;
const montarGaveta = () => renderHook(() => useAIForm(), { wrapper: naGaveta });
const gaveta = (aberta) => act(() => { useStore.setState({ sextaGavetaAberta: aberta }); });

describe('AIFormContext - recados: gaveta, falhas do banco e tentar de novo', () => {
    beforeEach(() => { useStore.setState({ sextaGavetaAberta: false }); });

    it('gaveta fechada segura o recado; ao abrir entra na conversa, salva em 1,5s e apaga aos 4s', async () => {
        const { result } = montarGaveta();
        await flush();
        await chegar([R('a')]);
        await avancar(70000);
        expect(doRecado(result)).toHaveLength(0);
        expect(rec.apagarRecados).not.toHaveBeenCalled();
        dados.salvarChat.mockClear();
        await gaveta(true);
        expect(doRecado(result).map(m => m.recadoId)).toEqual(['a']);
        await avancar(1500);
        expect(dados.salvarChat).toHaveBeenCalledTimes(1);
        expect(rec.apagarRecados).not.toHaveBeenCalled();
        await avancar(2500);
        expect(rec.apagarRecados).toHaveBeenCalledTimes(1);
        expect(rec.apagarRecados).toHaveBeenCalledWith('M1', 'Ana', ['a']);
    });

    it('carregarChat rejeitado: o recado aparece, mas nunca sai do banco', async () => {
        dados.carregarChat.mockRejectedValue(new Error('offline'));
        const { result } = montar();
        await flush();
        await chegar([R('a')]);
        expect(doRecado(result).map(m => m.recadoId)).toEqual(['a']);
        await avancar(120000);
        expect(rec.apagarRecados).not.toHaveBeenCalled();
    });

    it('salvarChat rejeitado na hora: nao apaga', async () => {
        dados.salvarChat.mockRejectedValue(new Error('negado'));
        const { result } = montar();
        await flush();
        await chegar([R('a')]);
        await avancar(120000);
        expect(doRecado(result)).toHaveLength(1);
        expect(dados.salvarChat).toHaveBeenCalled();
        expect(rec.apagarRecados).not.toHaveBeenCalled();
    });

    it('salvarChat que so rejeita depois de 10s: nao apaga antes de confirmar a gravacao', async () => {
        dados.salvarChat.mockImplementation(() => new Promise((_, rej) => setTimeout(() => rej(new Error('lento')), 10000)));
        montar();
        await flush();
        await chegar([R('a')]);
        await avancar(120000);
        expect(rec.apagarRecados).not.toHaveBeenCalled();
    });

    it('fechar a gaveta antes dos 4s ainda apaga o recado depois', async () => {
        const { result } = montarGaveta();
        await flush();
        await gaveta(true);
        await chegar([R('a')]);
        expect(doRecado(result)).toHaveLength(1);
        await avancar(500);
        await gaveta(false);
        await avancar(8000);
        expect(rec.apagarRecados).toHaveBeenCalledTimes(1);
        expect(rec.apagarRecados).toHaveBeenCalledWith('M1', 'Ana', ['a']);
    });

    it('tentarDeNovo mantem o recado que chegou depois do ultimo pedido', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const d = adiado();
        chamarGemini.mockReturnValueOnce(d.p).mockResolvedValue('resposta boa');
        const { result } = montar();
        await flush();
        let envio;
        await act(async () => { envio = result.current.enviarMensagem('o reino caiu'); });
        await chegar([R('a')]);
        await act(async () => { d.rej(new Error('falhou')); await envio; });
        expect(result.current.historico.map(m => m.tipo || m.role)).toEqual(['user', 'recado', 'erro']);
        await act(async () => { await result.current.tentarDeNovo(); });
        expect(result.current.historico.map(m => m.tipo || m.role)).toEqual(['recado', 'user', 'ai']);
        expect(doRecado(result).map(m => m.recadoId)).toEqual(['a']);
        expect(result.current.historico.filter(m => m.role === 'user')).toHaveLength(1);
        expect(result.current.historico.some(m => m.role === 'erro')).toBe(false);
        expect(result.current.historico.at(-1).texto).toBe('resposta boa');
    });
});
