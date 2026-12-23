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

describe('AIFormContext - entrega de recados', () => {
    it('so entra depois que a conversa carregou, e apaga do banco apos 4s', async () => {
        const d = adiado(); dados.carregarChat.mockReturnValue(d.p);
        useStore.setState({ sextaRecados: [R('a'), R('b', { persona: 'bb' })] });
        const { result } = montar();
        await avancar(10000);
        expect(doRecado(result)).toHaveLength(0);
        expect(rec.apagarRecados).not.toHaveBeenCalled();
        await act(async () => { d.res([M('user', 'antes')]); });
        expect(result.current.historico[0]).toEqual(M('user', 'antes'));
        expect(doRecado(result).map(m => m.recadoId)).toEqual(['a', 'b']);
        expect(doRecado(result)[0]).toMatchObject({ role: 'ai', tipo: 'recado' });
        expect(doRecado(result)[0].texto).toContain('Recado de Bia');
        expect(doRecado(result)[1].texto).toContain('BB');
        await avancar(3999);
        expect(rec.apagarRecados).not.toHaveBeenCalled();
        await avancar(1);
        expect(rec.apagarRecados).toHaveBeenCalledTimes(1);
        expect(rec.apagarRecados).toHaveBeenCalledWith('M1', 'Ana', ['a', 'b']);
        // a conversa foi salva antes de apagar
        expect(dados.salvarChat.mock.calls.at(-1)[2].filter(m => m.tipo === 'recado')).toHaveLength(2);
    });
    it('nao duplica: mesma lista de novo, ou recado ja presente na conversa salva', async () => {
        dados.carregarChat.mockResolvedValue([{ role: 'ai', tipo: 'recado', recadoId: 'a', texto: 'ja' }]);
        const { result } = montar();
        await flush();
        await chegar([R('a')]);
        expect(doRecado(result)).toHaveLength(1);
        await chegar([R('a'), R('b')]);
        await chegar([R('a'), R('b')]);
        expect(doRecado(result).map(m => m.recadoId)).toEqual(['a', 'b']);
        await avancar(4000);
        expect(rec.apagarRecados).toHaveBeenCalledTimes(1);
        expect(rec.apagarRecados).toHaveBeenCalledWith('M1', 'Ana', ['a', 'b']);
    });
    it('falha ao apagar nao quebra; unmount antes do prazo nao apaga', async () => {
        rec.apagarRecados.mockRejectedValue(new Error('x'));
        const a = montar();
        await flush();
        await chegar([R('a')]);
        await avancar(4000);
        expect(doRecado(a.result)).toHaveLength(1);
        a.unmount();
        rec.apagarRecados.mockClear();
        const b = montar();
        await flush();
        await chegar([R('z')]);
        b.unmount();
        await avancar(10000);
        expect(rec.apagarRecados).not.toHaveBeenCalled();
    });
    it('sem mesa nao entrega nem apaga', async () => {
        useStore.setState({ mesaId: '', sextaRecados: [R('a')] });
        const { result } = montar();
        await flush();
        await avancar(10000);
        expect(doRecado(result)).toHaveLength(0);
        expect(rec.apagarRecados).not.toHaveBeenCalled();
    });
});
