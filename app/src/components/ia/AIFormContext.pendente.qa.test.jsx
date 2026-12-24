import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderHook, act, cleanup } from '@testing-library/react';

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
import { marcarChatPendente, limparChatPendente, chatPendente } from './sextaFeiraChatLocal';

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

const enviar = async (r, texto) => {
    act(() => r.current.setMensagem(texto));
    await act(async () => { await r.current.enviarMensagem(); });
};
const CH = chaveLocal('M1', 'Ana');
const marca = () => localStorage.getItem(`${CH}__pendente`);
const textos = (l) => l.map(m => m.texto);
const nunca = () => new Promise(() => {});
const guardar = (msgs, pendente) => {
    localStorage.setItem(CH, JSON.stringify(msgs));
    if (pendente) marcarChatPendente(CH);
};
const escondido = (fn) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    return Promise.resolve(fn()).finally(() => { delete document.visibilityState; });
};
const abrirEEnviar = async (texto = 'a') => {
    const r = montar();
    await flush();
    chamarGemini.mockResolvedValue('r');
    await enviar(r.result, texto);
    return r;
};

describe('funções da marca de pendente', () => {
    it('marca, consulta e limpa, separado por chave', () => {
        expect(chatPendente('k')).toBe(false);
        marcarChatPendente('k');
        expect(chatPendente('k')).toBe(true);
        expect(chatPendente('outra')).toBe(false);
        limparChatPendente('k');
        expect(chatPendente('k')).toBe(false);
    });
    it('não lança sem localStorage', () => {
        const erro = () => { throw new Error('x'); };
        const spies = ['getItem', 'setItem', 'removeItem'].map(n => vi.spyOn(Storage.prototype, n).mockImplementation(erro));
        expect(() => { marcarChatPendente('k'); limparChatPendente('k'); }).not.toThrow();
        expect(chatPendente('k')).toBe(false);
        spies.forEach(s => s.mockRestore());
    });
});

describe('ciclo da marca', () => {
    it('abrir sem mexer não marca', async () => {
        guardar([M('user', 'x')]);
        montar();
        await flush();
        expect(marca()).toBeNull();
    });
    it('marca ao mudar e só limpa quando a mesa confirma', async () => {
        const d = adiado();
        dados.salvarChat.mockReturnValue(d.p);
        await abrirEEnviar();
        expect(marca()).not.toBeNull();
        await avancar(1500);
        expect(marca()).not.toBeNull();
        await act(async () => { d.res(); await d.p; });
        expect(marca()).toBeNull();
    });
    it('falha ao salvar mantém a marca', async () => {
        dados.salvarChat.mockRejectedValue(new Error('offline'));
        await abrirEEnviar();
        await avancar(1500);
        expect(marca()).not.toBeNull();
    });
    it('confirmação antiga não limpa se o histórico andou', async () => {
        const d = adiado();
        dados.salvarChat.mockReturnValueOnce(d.p).mockImplementation(nunca);
        const { result } = await abrirEEnviar();
        await avancar(1500);
        await enviar(result, 'b');
        await act(async () => { d.res(); await d.p; });
        expect(marca()).not.toBeNull();
    });
    it('não limpa se o localStorage foi escrito por outra tela', async () => {
        const d = adiado();
        dados.salvarChat.mockReturnValue(d.p);
        await abrirEEnviar();
        await avancar(1500);
        guardar([M('user', 'de outra tela')]);
        await act(async () => { d.res(); await d.p; });
        expect(marca()).not.toBeNull();
    });
    it('desmontar: o save na hora confirma e limpa a marca', async () => {
        const { unmount } = await abrirEEnviar();
        unmount();
        await flush();
        expect(marca()).toBeNull();
    });
});

describe('carga com cópia pendente', () => {
    it('junta com a remota, sobe o resultado e limpa a marca', async () => {
        guardar([M('user', 'a'), M('user', 'cel')], true);
        dados.carregarChat.mockResolvedValue([M('user', 'a'), M('user', 'pc')]);
        const d = adiado();
        dados.salvarChat.mockReturnValue(d.p);
        const { result } = montar();
        await flush();
        expect(textos(result.current.historico)).toEqual(['a', 'pc', 'cel']);
        expect(dados.salvarChat).toHaveBeenCalledTimes(1);
        expect(textos(dados.salvarChat.mock.calls[0][2])).toEqual(['a', 'pc', 'cel']);
        await act(async () => { d.res(); await d.p; });
        await avancar(5000);
        expect(dados.salvarChat).toHaveBeenCalledTimes(1);
        expect(marca()).toBeNull();
    });
    it('mensagem enviada durante a carga fica depois da junção', async () => {
        guardar([M('user', 'cel')], true);
        const d = adiado();
        dados.carregarChat.mockReturnValue(d.p);
        const { result } = montar();
        chamarGemini.mockResolvedValue('r');
        await enviar(result, 'nova');
        await act(async () => { d.res([M('user', 'pc')]); await d.p; });
        await flush();
        expect(textos(result.current.historico)).toEqual(['pc', 'cel', 'nova', 'r']);
    });
    it('mesa vazia: sobe a local pendente', async () => {
        guardar([M('user', 'cel')], true);
        montar();
        await flush();
        expect(textos(dados.salvarChat.mock.calls[0][2])).toEqual(['cel']);
        expect(marca()).toBeNull();
    });
    it('local vazia pendente = limpa: vence a remota', async () => {
        guardar([], true);
        dados.carregarChat.mockResolvedValue([M('user', 'velha')]);
        const { result } = montar();
        await flush();
        expect(result.current.historico).toEqual([]);
        expect(dados.salvarChat).toHaveBeenCalledWith('M1', 'Ana', []);
        expect(marca()).toBeNull();
    });
    it('limpar e fechar antes de confirmar: ao reabrir continua limpa', async () => {
        dados.carregarChat.mockResolvedValue([M('user', 'velha')]);
        dados.salvarChat.mockImplementation(nunca);
        vi.spyOn(window, 'confirm').mockReturnValue(true);
        const a = montar();
        await flush();
        await act(async () => { await a.result.current.limparChat(); });
        a.unmount();
        const b = montar();
        await flush();
        expect(b.result.current.historico).toEqual([]);
        window.confirm.mockRestore();
    });
    it('falha ao carregar mantém local e marca', async () => {
        guardar([M('user', 'cel')], true);
        dados.carregarChat.mockRejectedValue(new Error('offline'));
        const { result } = montar();
        await flush();
        expect(textos(result.current.historico)).toEqual(['cel']);
        expect(marca()).not.toBeNull();
    });
    it('fechar logo após a carga: confirmação do save de junção limpa a marca', async () => {
        guardar([M('user', 'cel')], true);
        const d = adiado();
        dados.salvarChat.mockReturnValue(d.p);
        const { unmount } = montar();
        await flush();
        unmount();
        await act(async () => { d.res(); await d.p; });
        expect(marca()).toBeNull();
    });
    it('cópia local corrompida com marca não apaga a conversa da mesa', async () => {
        localStorage.setItem(CH, '{quebrado');
        marcarChatPendente(CH);
        dados.carregarChat.mockResolvedValue([M('user', 'da mesa')]);
        const { result } = montar();
        await flush();
        expect(textos(result.current.historico)).toEqual(['da mesa']);
    });
});

describe('gravação imediata', () => {
    it('pagehide grava na hora, uma vez só', async () => {
        await abrirEEnviar();
        act(() => { window.dispatchEvent(new Event('pagehide')); window.dispatchEvent(new Event('pagehide')); });
        expect(dados.salvarChat).toHaveBeenCalledTimes(1);
        await avancar(5000);
        expect(dados.salvarChat).toHaveBeenCalledTimes(1);
    });
    it('visibilitychange ainda visível não antecipa', async () => {
        await abrirEEnviar();
        act(() => { document.dispatchEvent(new Event('visibilitychange')); });
        expect(dados.salvarChat).not.toHaveBeenCalled();
    });
    it('histórico que muda com a página escondida grava sem debounce', async () => {
        await escondido(() => abrirEEnviar());
        expect(dados.salvarChat).toHaveBeenCalled();
        expect(textos(dados.salvarChat.mock.calls.at(-1)[2])).toEqual(['a', 'r']);
    });
    it('sem nada pendente, pagehide e desmontar não gravam', async () => {
        const { unmount } = montar();
        await flush();
        act(() => { window.dispatchEvent(new Event('pagehide')); });
        unmount();
        expect(dados.salvarChat).not.toHaveBeenCalled();
    });
    it('depois de desmontar os listeners saem', async () => {
        const { unmount } = await abrirEEnviar();
        unmount();
        window.dispatchEvent(new Event('pagehide'));
        expect(dados.salvarChat).toHaveBeenCalledTimes(1);
    });
});
