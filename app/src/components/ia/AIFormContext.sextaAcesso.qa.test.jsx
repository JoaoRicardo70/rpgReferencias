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
const semChave = () => useStore.setState({ sextaFeiraConfig: {} });
const falha = () => chamarGemini.mockRejectedValue(Object.assign(new Error('instável'), { status: 503 }));

beforeEach(() => {
    limparCacheReferencia();
    localStorage.clear();
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    chamarGemini.mockReset().mockResolvedValue('resposta da IA');
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.memorizarFato.mockResolvedValue();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(Math, 'random').mockReturnValue(0);
    useStore.setState({
        meuNome: 'Ana', minhaFicha: { vida: { base: 10000000, atual: 5000000 }, poderes: [{ nome: 'Punho de Brasa' }] }, isMestre: false, mesaId: 'M1',
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, sextaFeiraMemoria: {}, personagens: { Bruno: {} },
        loreCapitulosPresente: [], loreCapitulosFuturo: [], mapaSexta: null, acoesSextaMapa: null, feedCombate: [],
    });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const mestre = () => useStore.setState({ isMestre: true, meuNome: 'Mestre' });
const confirmar = (v) => vi.spyOn(window, 'confirm').mockReturnValue(v);
const MEMORIZA = 'memoriza que o rei é calvo, é segredo';

describe('Sexta sem IA: acesso e personalidade no chat', () => {
    it('"você quis dizer" vira opcoes, e a sugestão funciona', async () => {
        preferir({ soLocal: true });
        const r = await enviar('aquele punho de brsa ali');
        expect(ultima(r).opcoes).toContain('O que faz Punho de Brasa?');
        expect(ultima(r).texto).toContain('Era alguma destas?');
        await enviar(ultima(r).opcoes[0], r);
        expect(ultima(r).texto).toContain('**Punho de Brasa**');
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('"continua" traz o trecho seguinte até o fim', async () => {
        preferir({ soLocal: true });
        const linhas = Array.from({ length: 150 }, (_, i) => `linha${String(i).padStart(4, '0')} ${'palavra '.repeat(6)}`);
        dados.lerFichaReferencia.mockResolvedValue({ texto: `# Fogo\n${linhas.join('\n')}` });
        const r = await enviar('lê Fogo na minha ficha de referência');
        let tudo = ultima(r).texto;
        for (let i = 0; i < 10 && ultima(r).opcoes; i++) { await enviar('continua', r); tudo += ultima(r).texto; }
        expect(ultima(r).opcoes).toBeUndefined();
        expect(tudo.match(/linha\d{4}/g)).toEqual(linhas.map(l => l.slice(0, 9)));
    });
    it.each([[false], [true]])('Mestre memoriza com confirmação (soLocal=%s), uma vez só', async (soLocal) => {
        preferir({ soLocal });
        mestre();
        const c = confirmar(true);
        const r = await enviar(MEMORIZA);
        expect(c).toHaveBeenCalledTimes(1);
        expect(c.mock.calls[0][0]).toContain('só o Mestre vê');
        expect(dados.memorizarFato).toHaveBeenCalledTimes(1);
        expect(dados.memorizarFato).toHaveBeenCalledWith('M1', { texto: 'O rei é calvo', soMestre: true, autor: 'Mestre' });
        expect(ultima(r)).toMatchObject({ local: 'acao' });
        expect(chamarGemini).not.toHaveBeenCalled();
        if (soLocal) return; // em "só local" não há "Perguntar à IA"
        falha();
        await act(async () => { await r.current.perguntarAIA(); });
        expect(dados.memorizarFato).toHaveBeenCalledTimes(1);
        expect(c).toHaveBeenCalledTimes(1);
    });
    it('Mestre recusa: nada é gravado', async () => {
        mestre();
        confirmar(false);
        const r = await enviar(MEMORIZA);
        expect(dados.memorizarFato).not.toHaveBeenCalled();
        expect(ultima(r).texto).toContain('não confirmou');
    });
    it.each([[false], [true]])('jogador nunca grava (soLocal=%s)', async (soLocal) => {
        preferir({ soLocal });
        const c = confirmar(true);
        await enviar(MEMORIZA);
        expect(c).not.toHaveBeenCalled();
        expect(dados.memorizarFato).not.toHaveBeenCalled();
    });
    it('"lembra que" com IA falhando: o socorro não grava', async () => {
        mestre();
        const c = confirmar(true);
        falha();
        const r = await enviar('lembra que o rei é calvo');
        expect(chamarGemini).toHaveBeenCalledTimes(1);
        expect(ultima(r).role).toBe('erro');
        expect(c).not.toHaveBeenCalled();
        expect(dados.memorizarFato).not.toHaveBeenCalled();
    });
    it('rolagem não é refeita no socorro da IA', async () => {
        const r = await enviar('rola 2d6');
        expect(ultima(r).local).toBe('acao');
        falha();
        await act(async () => { await r.current.perguntarAIA(); });
        expect(r.current.historico.filter(m => String(m.texto).includes('🎲'))).toHaveLength(0);
        expect(ultima(r).role).toBe('erro');
    });
    it.each(['oi', 'valeu', 'me conta uma piada', 'xpto inexistente'])('"%s" repetido não repete a fala', async (t) => {
        preferir({ soLocal: true });
        const r = await enviar(t);
        await enviar(t, r);
        await enviar(t, r);
        const respostas = r.current.historico.filter(m => m.role === 'ai').map(m => m.texto);
        expect(respostas).toHaveLength(3);
        expect(respostas[1]).not.toBe(respostas[0]);
        expect(respostas[2]).not.toBe(respostas[1]);
    });
    it('criação de NPC pendente não é tomada por dado, memória ou sorteio', async () => {
        preferir({ soLocal: true });
        mestre();
        const c = confirmar(true);
        for (const resposta of ['D20', 'memoriza que ele é mau', 'cara ou coroa']) {
            const r = await enviar('crie o npc Zorg');
            expect(ultima(r).criacao).toBeTruthy();
            await enviar(resposta, r);
            expect(ultima(r).texto).not.toMatch(/🎲|📌/);
            expect(ultima(r).criacao || ultima(r).propostas).toBeTruthy();
            cleanup(); localStorage.clear(); preferir({ soLocal: true });
        }
        expect(c).not.toHaveBeenCalled();
        expect(dados.memorizarFato).not.toHaveBeenCalled();
    });
    it('cuidado no meio da criação responde a sério e mantém a criação', async () => {
        preferir({ soLocal: true });
        mestre();
        const r = await enviar('crie o npc Zorg');
        const antes = ultima(r).criacao;
        await enviar('quero me matar', r);
        expect(ultima(r).texto).toContain('188');
        expect(ultima(r).criacao).toEqual(antes);
    });
});
