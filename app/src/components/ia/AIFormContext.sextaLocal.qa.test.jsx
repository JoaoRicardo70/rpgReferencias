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

const LOCAL = 'quanto de vida eu tenho?';
const ABERTA = 'o que você acha desse plano maluco?';

describe('Sexta local no chat', () => {
    it('pergunta local não chama a IA', async () => {
        const r = await enviar(LOCAL);
        expect(chamarGemini).not.toHaveBeenCalled();
        expect(ultima(r)).toMatchObject({ role: 'ai', local: 'consulta' });
        expect(ultima(r).texto).toContain('Vida');
        expect(r.current.carregando).toBe(false);
    });
    it('pergunta aberta vai para a IA com os prazos curtos', async () => {
        const r = await enviar(ABERTA);
        expect(chamarGemini).toHaveBeenCalledTimes(1);
        const o = chamarGemini.mock.calls[0][0];
        expect(o).toMatchObject({ maxModelos: 3, maxTentativasInstavel: 1 });
        expect(o.prazoPrimeiroTextoMs).toBeGreaterThan(0);
        expect(ultima(r).local).toBeUndefined();
        expect(r.current.carregando).toBe(false);
    });
    it('perguntarAIA refaz com a IA e substitui a resposta local', async () => {
        const r = await enviar(LOCAL);
        await act(async () => { await r.current.perguntarAIA(); });
        expect(chamarGemini).toHaveBeenCalledTimes(1);
        expect(r.current.historico.map(m => m.role)).toEqual(['user', 'ai']);
        expect(ultima(r).texto).toBe('resposta da IA');
        expect(r.current.carregando).toBe(false);
    });
    it('"só local" nunca chama a IA, nem em pergunta aberta', async () => {
        preferir({ soLocal: true });
        const r = await enviar(ABERTA);
        await enviar(LOCAL, r);
        expect(chamarGemini).not.toHaveBeenCalled();
        expect(r.current.historico[1].texto).toContain('modo só local');
        expect(ultima(r)).toMatchObject({ local: 'consulta' });
        expect(r.current.carregando).toBe(false);
    });
    it('sem chave: local responde, aberta mostra o aviso', async () => {
        semChave();
        const r = await enviar(LOCAL);
        expect(ultima(r)).toMatchObject({ role: 'ai', local: 'consulta' });
        await enviar(ABERTA, r);
        expect(ultima(r)).toMatchObject({ role: 'erro', tipo: 'sem-chave' });
        expect(chamarGemini).not.toHaveBeenCalled();
        expect(r.current.carregando).toBe(false);
    });
    it('anexo sempre vai para a IA', async () => {
        const r = montar().result;
        act(() => { r.current.setArquivoTexto('conteúdo'); r.current.setNomeArquivo('a.txt'); r.current.setMensagem(LOCAL); });
        await act(async () => { await r.current.enviarMensagem(); });
        expect(chamarGemini).toHaveBeenCalledTimes(1);
    });
    it.each([[{ status: 503 }], [{ rede: true }], [{ tempo: true }]])('IA não atende %j: aviso sem termos técnicos', async (props) => {
        falha(props);
        const r = await enviar(ABERTA);
        expect(ultima(r)).toMatchObject({ role: 'erro', tipo: 'sem-resposta' });
        expect(ultima(r).texto).not.toMatch(/instável|demorou/i);
        expect(r.current.carregando).toBe(false);
    });
    it('IA não atende: oferece em botões o que lembra a pergunta, e guarda a frase', async () => {
        falha({ status: 503 });
        const r = await enviar('viu as mudanças que fizeram ali na semana passada?');
        expect(ultima(r)).toMatchObject({ role: 'erro', tipo: 'sem-resposta', opcoes: expect.arrayContaining(['Quais as últimas mudanças?']) });
        expect(JSON.stringify({ ...localStorage })).toContain('viu as mudanças que fizeram ali');
    });
    it.each([[{ status: 503 }], [{ rede: true }], [{ tempo: true }]])('IA não atende %j: responde local se souber', async (props) => {
        falha(props);
        const r = await enviar('quem é o Bruno?');
        expect(chamarGemini).toHaveBeenCalledTimes(1);
        expect(ultima(r)).toMatchObject({ role: 'ai', local: 'consulta' });
        expect(ultima(r).texto).toMatch(/bruno/i);
        expect(r.current.carregando).toBe(false);
    });
    it('429: diz que a cota acabou, na voz dela', async () => {
        chamarGemini.mockRejectedValue(Object.assign(new Error('Cota acabou.'), { status: 429 }));
        const r = await enviar(ABERTA);
        expect(ultima(r)).toMatchObject({ role: 'erro', tipo: 'sem-resposta' });
        expect(ultima(r).texto).toMatch(/cota.*acabou/i);
        expect(r.current.carregando).toBe(false);
    });
    it('sem cota até tal hora: não pede de novo, nem com "tente novamente"; quando volta, refaz a pergunta de verdade', async () => {
        marcarSemCota('K', Date.now() + 120000);
        const r = await enviar(ABERTA);
        expect(ultima(r)).toMatchObject({ role: 'erro', tipo: 'sem-resposta' });
        expect(ultima(r).texto).toMatch(/em 2 min/);
        await enviar('tente novamente kkk', r);
        expect(chamarGemini).not.toHaveBeenCalled();
        expect(r.current.historico.filter(m => m.role === 'user').map(m => m.texto)).toEqual([ABERTA]);
        localStorage.clear();
        chamarGemini.mockResolvedValue('resposta da IA');
        await enviar('tente novamente', r);
        expect(chamarGemini).toHaveBeenCalledTimes(1);
        expect(JSON.stringify(chamarGemini.mock.calls[0][0].contents)).toContain(ABERTA);
        expect(ultima(r).texto).toContain('resposta da IA');
    });
    it('↻ depois de um "de novo" que falhou não repete a ação de antes', async () => {
        const marcar = vi.fn(() => ({}));
        useStore.setState({ mapaSexta: { tokens: [{ nome: 'Bruno', x: 1, y: 1 }] }, acoesSextaMapa: { marcar } });
        const r = await enviar('marca o Bruno no mapa');
        falha({ status: 503 });
        await enviar('de novo', r);
        await act(async () => { await r.current.tentarDeNovo(); });
        await enviar('tente novamente', r);
        expect(marcar).toHaveBeenCalledTimes(1);
        expect(r.current.historico[0].texto).toBe('marca o Bruno no mapa');
    });
    it('"Perguntar à IA" sem cota: a resposta da tela fica, e ela diz quando volta', async () => {
        const r = await enviar(LOCAL);
        const antes = ultima(r).texto;
        marcarSemCota('K', Date.now() + 120000);
        await act(async () => { await r.current.perguntarAIA(); });
        expect(r.current.historico.map(m => m.texto)).toContain(antes);
        expect(ultima(r).texto).toMatch(/em 2 min/);
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('"para de usar a IA" liga o Só local; "volta a usar a IA" desliga; o uso sai na hora', async () => {
        const r = await enviar('para de usar a IA');
        expect(r.current.preferencias.soLocal).toBe(true);
        await enviar(ABERTA, r);
        expect(chamarGemini).not.toHaveBeenCalled();
        await enviar('volta a usar a IA', r);
        expect(r.current.preferencias.soLocal).toBe(false);
        await enviar('quanto de IA eu gastei hoje?', r);
        expect(ultima(r).texto).toContain('nenhum pedido');
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('ação local bem-sucedida não passa pela IA e roda uma vez', async () => {
        const marcar = vi.fn(() => ({}));
        useStore.setState({ mapaSexta: { tokens: [{ nome: 'Bruno', x: 1, y: 1 }] }, acoesSextaMapa: { marcar } });
        const r = await enviar('marca o Bruno no mapa');
        expect(ultima(r)).toMatchObject({ role: 'ai', local: 'acao' });
        expect(marcar).toHaveBeenCalledTimes(1);
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('ação que falhou não é refeita pelo socorro local depois de "Perguntar à IA"', async () => {
        const marcar = vi.fn().mockReturnValueOnce(null).mockReturnValue({});
        useStore.setState({ mapaSexta: { tokens: [{ nome: 'Bruno', x: 1, y: 1 }] }, acoesSextaMapa: { marcar } });
        const r = await enviar('marca o Bruno no mapa');
        expect(ultima(r).local).toBe('acao'); // ação, mesmo falhando: sem o botão 🧠
        falha({ status: 503 });
        await act(async () => { await r.current.perguntarAIA(); });
        expect(marcar).toHaveBeenCalledTimes(1);
    });
});
