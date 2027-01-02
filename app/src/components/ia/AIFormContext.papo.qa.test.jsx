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
import { marcarSemCota } from '../../services/cotaIA';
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
const falha = (props) => chamarGemini.mockRejectedValue(Object.assign(new Error('O Gemini está instável agora (demorou).'), props));

beforeEach(() => {
    limparCacheReferencia();
    localStorage.clear();
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    chamarGemini.mockReset().mockResolvedValue('resposta da IA');
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    useStore.setState({
        meuNome: 'Ana', minhaFicha: { vida: { base: 10000000, atual: 5000000 } }, isMestre: false, mesaId: 'M1',
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, sextaFeiraMemoria: {}, personagens: { Bruno: {} },
        loreCapitulosPresente: [], loreCapitulosFuturo: [], mapaSexta: null, acoesSextaMapa: null,
    });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const NOVIDADES = 'quais as últimas mudanças?';
const ABERTA = 'o que o rei pretende com essa guerra?';
const conversar = async (...frases) => {
    const r = montar().result;
    for (const f of frases) await enviar(f, r);
    return r;
};

describe('papo no chat, com a IA ligada', () => {
    it('"o que achou?" depois das mudanças é respondido na hora', async () => {
        const r = await conversar(NOVIDADES, 'o que achou?');
        expect(chamarGemini).not.toHaveBeenCalled();
        expect(ultima(r)).toMatchObject({ role: 'ai', local: 'consulta', plano: { id: 'conversa', args: { tipo: 'opiniaoNovidades' } } });
    });
    it('"legal" no meio não perde o assunto', async () => {
        const r = await conversar(NOVIDADES, 'legal', 'o que achou?');
        expect(chamarGemini).not.toHaveBeenCalled();
        expect(ultima(r).plano.args.tipo).toBe('opiniaoNovidades');
    });
    it('a IA perguntou: "beleza" é resposta para ela', async () => {
        chamarGemini.mockResolvedValue('Quer que eu detalhe o plano?');
        await conversar(ABERTA, 'beleza');
        expect(chamarGemini).toHaveBeenCalledTimes(2);
    });
    it('a IA não perguntou: "o que achou?" ainda é dela', async () => {
        chamarGemini.mockResolvedValue('O rei quer o porto.');
        const r = await conversar(ABERTA, 'o que achou?');
        expect(chamarGemini).toHaveBeenCalledTimes(2);
        expect(ultima(r).texto).toBe('O rei quer o porto.');
    });
    it('se a IA cai com 503 no "o que achou?", sai uma opinião local', async () => {
        chamarGemini.mockResolvedValueOnce('O rei quer o porto.');
        falha({ status: 503 });
        const r = await conversar(ABERTA, 'o que achou?');
        expect(chamarGemini).toHaveBeenCalledTimes(2);
        expect(ultima(r)).toMatchObject({ role: 'ai', local: 'consulta', plano: { id: 'conversa', args: { tipo: 'opiniao' } } });
    });
    it.each([
        [{ status: 503 }, /servidores do Google estão lotados/],
        [{ rede: true }, /a sua conexão com ela caiu/],
    ])('pergunta que ela não sabe, falha %j: diz o motivo', async (props, motivo) => {
        falha(props);
        const r = await conversar(ABERTA);
        expect(ultima(r)).toMatchObject({ role: 'erro', tipo: 'sem-resposta' });
        expect(ultima(r).texto).toMatch(motivo);
    });
    it('pedra, papel ou tesoura: convite e jogada, com botões', async () => {
        const r = await conversar('pedra, papel ou tesoura');
        expect(ultima(r).opcoes).toEqual(['Pedra', 'Papel', 'Tesoura']);
        await enviar('pedra', r);
        expect(ultima(r).texto).toMatch(/Você: \*\*pedra\*\*\. Eu: \*\*(pedra|papel|tesoura)\*\*/);
        expect(ultima(r).opcoes).toEqual(['Pedra', 'Papel', 'Tesoura']);
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('"repete" repete a última resposta', async () => {
        const r = await conversar(NOVIDADES);
        const antes = ultima(r).texto;
        await enviar('repete', r);
        expect(ultima(r).texto).toBe(antes);
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('sem chave: "obrigado" é respondido, sem aviso da chave', async () => {
        semChave();
        const r = await conversar('obrigado');
        expect(ultima(r)).toMatchObject({ role: 'ai', local: 'consulta' });
        expect(r.current.historico.some(m => m.tipo === 'sem-chave')).toBe(false);
        expect(chamarGemini).not.toHaveBeenCalled();
    });
});
