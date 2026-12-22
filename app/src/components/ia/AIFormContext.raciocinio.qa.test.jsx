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
}));

import { AIFormProvider, useAIForm } from './AIFormContext';
import useStore from '../../stores/useStore';
import * as dados from '../../services/sextaFeiraDados';
import { chamarGemini } from '../../services/sextaFeiraIA';

const CHAVE_PREF = 'rpgSextaFeira_preferencias';
const wrapper = ({ children }) => <AIFormProvider>{children}</AIFormProvider>;
const montar = () => renderHook(() => useAIForm(), { wrapper });
const usarModelo = (modelo) => useStore.setState({ sextaFeiraConfig: { chaveGemini: 'K', modelo } });
const enviar = async (r, t) => { await act(async () => { await r.current.enviarMensagem(t); }); };
const args = () => chamarGemini.mock.calls[0][0];

beforeEach(() => {
    localStorage.clear();
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    chamarGemini.mockReset();
    chamarGemini.mockResolvedValue('resp');
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.carregarEventosFeedDesde.mockResolvedValue([]);
    dados.carregarTranscricoesDesde.mockResolvedValue([]);
    useStore.setState({
        meuNome: 'Ana', minhaFicha: {}, isMestre: false, mesaId: 'M1', registrosCompartilhados: false,
        sextaFeiraMemoria: {}, personagens: {}, feedCombate: [], resumoTurnoMapa: null, cenario: null,
        loreCapitulosPresente: [], loreCapitulosFuturo: [],
    });
    usarModelo('gemini-3.8-flash');
});
afterEach(() => cleanup());

describe('definirRaciocinio', () => {
    it.each(['rapido', 'equilibrado', 'profundo', 'auto'])('salva %s', (n) => {
        const { result } = montar();
        act(() => result.current.definirRaciocinio(n));
        expect(result.current.preferencias.raciocinio).toBe(n);
        expect(JSON.parse(localStorage.getItem(CHAVE_PREF)).raciocinio).toBe(n);
    });
    it.each(['turbo', '', null, undefined, 'PROFUNDO'])('ignora invalido %s', (v) => {
        const { result } = montar();
        act(() => result.current.definirRaciocinio('rapido'));
        act(() => result.current.definirRaciocinio(v));
        expect(result.current.preferencias.raciocinio).toBe('rapido');
        expect(JSON.parse(localStorage.getItem(CHAVE_PREF)).raciocinio).toBe('rapido');
    });
});

describe('processarEnvio -> nivel', () => {
    it.each([['oi sexta', 'low', 5], ['quem está aqui?', 'medium', 5], ['crie uma técnica', 'high', 8]])
    ('%s -> %s / %i rodadas', async (t, nivel, rodadas) => {
        const { result } = montar();
        await enviar(result, t);
        expect(args().configuracaoGeracao).toEqual({ thinkingConfig: { thinkingLevel: nivel } });
        expect(args().maxRodadas).toBe(rodadas);
        expect(args().modelo).toBe('gemini-3.8-flash');
    });
    it('a preferencia fixa vence', async () => {
        const { result } = montar();
        act(() => result.current.definirRaciocinio('rapido'));
        await enviar(result, 'crie uma técnica');
        expect(args().configuracaoGeracao.thinkingConfig.thinkingLevel).toBe('low');
        expect(args().maxRodadas).toBe(5);
    });
    it('anexo -> profundo', async () => {
        const { result } = montar();
        act(() => { result.current.setArquivoTexto('CONTEUDO'); result.current.setNomeArquivo('a.txt'); result.current.setMensagem('oi'); });
        await act(async () => { await result.current.enviarMensagem(); });
        expect(args().maxRodadas).toBe(8);
    });
    it('modelo antigo: sem configuracaoGeracao, rodadas seguem o nivel', async () => {
        usarModelo('gemini-2.0-flash');
        const { result } = montar();
        await enviar(result, 'crie um npc');
        expect(args()).not.toHaveProperty('configuracaoGeracao');
        expect(args().maxRodadas).toBe(8);
    });
    it('2.5 usa thinkingBudget', async () => {
        usarModelo('gemini-2.5-flash');
        const { result } = montar();
        await enviar(result, 'crie um npc');
        expect(args().configuracaoGeracao).toEqual({ thinkingConfig: { thinkingBudget: 24576 } });
    });
    it('progresso marca profundo enquanto carrega', async () => {
        chamarGemini.mockImplementation(() => new Promise(() => {}));
        const { result } = montar();
        await act(async () => { result.current.enviarMensagem('crie um npc'); });
        expect(result.current.progressoSexta.profundo).toBe(true);
    });
});
