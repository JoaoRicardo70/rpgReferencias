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

const mestre = (pref = { soLocal: true }) => {
    if (pref) preferir(pref);
    useStore.setState({ isMestre: true, meuNome: 'Gm' });
};
const andarTudo = async (r, textos) => { for (const t of textos) await enviar(t, r); };
const FICHA = JSON.stringify({ formato: 'npc-sexta', nome: 'Shoto', ameaca: 'chefe', elemento: 'Gelo', historia: 'h'.repeat(600), magias: [{ nome: 'Muro', elemento: 'Gelo' }] }, null, 2);
const CURTO = '📥 Ficha de NPC colada da outra IA';
const conferirCartao = (r, nome) => {
    const m = ultima(r);
    expect(m.propostas).toHaveLength(1);
    expect(m.propostas[0]).toMatchObject({ tipo: 'npc', estado: 'nova' });
    expect(m.propostas[0].objeto.nome).toBe(nome);
    expect(m.criacao).toBeUndefined();
};

describe('NPC guiado no chat (Mestre)', () => {
    it('"só local": "crie Shoto Todoroki" pergunta com opções e não chama a IA', async () => {
        mestre();
        const r = await enviar('crie Shoto Todoroki');
        expect(ultima(r).criacao).toMatchObject({ tipo: 'npc', dados: { nome: 'Shoto Todoroki' } });
        expect(ultima(r).opcoes).toHaveLength(3);
        expect(ultima(r).opcoes).toContain('Cancelar');
        expect(chamarGemini).not.toHaveBeenCalled();
        expect(r.current.carregando).toBe(false);
    });
    it('vai até o fim e sai o cartão de NPC', async () => {
        mestre();
        const r = await enviar('crie Shoto Todoroki');
        await andarTudo(r, ['📝 Perguntas', 'Chefe', 'Gelo', 'Pular', 'Inventa você', 'Desarmado', 'Pular']);
        conferirCartao(r, 'Shoto Todoroki');
        expect(ultima(r).propostas[0].objeto.magias.length).toBeGreaterThan(0);
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('ficha colada: texto curto na conversa e cartão', async () => {
        mestre();
        const r = await enviar('crie Shoto');
        await andarTudo(r, ['📋 Instrução para outra IA']);
        expect(ultima(r)).toMatchObject({ copiar: 'npc', criacao: { etapa: 'colar' } });
        await enviar(FICHA, r);
        expect(r.current.historico.at(-2)).toMatchObject({ role: 'user', texto: CURTO });
        conferirCartao(r, 'Shoto');
        expect(ultima(r).propostas[0].objeto.historia).toHaveLength(600);
    });
    it('ficha com a marca vale sem criação em andamento', async () => {
        mestre();
        const r = await enviar(FICHA);
        expect(r.current.historico.at(-2).texto).toBe(CURTO);
        conferirCartao(r, 'Shoto');
    });
    it('ficha sem a marca e cortada durante a etapa de colar: erro e continua esperando', async () => {
        mestre();
        const r = await enviar('crie Shoto');
        await andarTudo(r, ['instrução', `{"nome":"Shoto","historia":"${'h'.repeat(500)}`]);
        expect(ultima(r).texto).toContain('cortado');
        expect(ultima(r).criacao.etapa).toBe('colar');
        await enviar('{"nome":"Shoto"}', r);
        conferirCartao(r, 'Shoto');
    });
    it('pergunta no meio é respondida e a criação continua', async () => {
        mestre();
        const r = await enviar('crie Shoto');
        await andarTudo(r, ['perguntas', 'de quem é a vez?']);
        expect(ultima(r).texto).toContain('Voltando ao NPC');
        expect(ultima(r).texto).toMatch(/combate/i);
        expect(ultima(r).criacao.etapa).toBe('ameaca');
        await enviar('Elite', r);
        expect(ultima(r).criacao.dados.ameaca).toBe('elite');
    });
    it('pergunta que ela não sabe no meio: mantém a criação', async () => {
        mestre();
        const r = await enviar('crie Shoto');
        await andarTudo(r, ['qual o sentido de tudo isso?']);
        expect(ultima(r).texto).toContain('no meio da criação');
        expect(ultima(r).criacao).toBeTruthy();
    });
    it('cancelar encerra', async () => {
        mestre();
        const r = await enviar('crie Shoto');
        await enviar('Cancelar', r);
        expect(ultima(r).texto).toContain('cancelada');
        expect(ultima(r).criacao).toBeUndefined();
        await enviar('Chefe', r);
        expect(ultima(r).criacao).toBeUndefined();
    });
    it('sem chave funciona igual', async () => {
        useStore.setState({ isMestre: true, meuNome: 'Gm', sextaFeiraConfig: {} });
        const r = await enviar('crie Shoto Todoroki');
        expect(ultima(r).criacao).toBeTruthy();
        await andarTudo(r, ['perguntas', 'Forte', '✅ Criar já']);
        conferirCartao(r, 'Shoto Todoroki');
        expect(r.current.historico.some(m => m.role === 'erro')).toBe(false);
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('sem chave: ficha colada vira cartão', async () => {
        useStore.setState({ isMestre: true, meuNome: 'Gm', sextaFeiraConfig: {} });
        const r = await enviar(FICHA);
        conferirCartao(r, 'Shoto');
    });
    it('com chave e IA fora do ar (503), a pergunta guiada aparece', async () => {
        mestre(null);
        falha({ status: 503 });
        const r = await enviar('crie Shoto');
        expect(chamarGemini).toHaveBeenCalledTimes(1);
        expect(ultima(r)).toMatchObject({ role: 'ai', criacao: { tipo: 'npc', dados: { nome: 'Shoto' } } });
        expect(ultima(r).opcoes.length).toBeGreaterThan(0);
        expect(r.current.carregando).toBe(false);
    });
    it('com chave e IA no ar, "crie Shoto" vai para a IA', async () => {
        mestre(null);
        const r = await enviar('crie Shoto');
        expect(chamarGemini).toHaveBeenCalledTimes(1);
        expect(ultima(r).criacao).toBeUndefined();
    });
    it('"só local": comando de clima "faz chover" não vira NPC', async () => {
        mestre();
        const r = await enviar('faz chover');
        expect(ultima(r).criacao).toBeUndefined();
    });
});

describe('jogador e continuação', () => {
    it.each(['crie Shoto Todoroki', 'crie o npc Shoto sem ia'])('jogador não entra no fluxo guiado: %s', async (t) => {
        preferir({ soLocal: true });
        const r = await enviar(t);
        expect(ultima(r).criacao).toBeUndefined();
        expect(ultima(r).propostas).toBeUndefined();
    });
    it('jogador colando a ficha não ganha cartão', async () => {
        preferir({ soLocal: true });
        const r = await enviar(FICHA);
        expect(ultima(r).propostas).toBeUndefined();
        expect(r.current.historico.at(-2).texto).not.toBe(CURTO);
    });
    it('"e a mana?" depois de "minha vida" responde na hora', async () => {
        useStore.setState({ minhaFicha: { vida: { base: 10000000, atual: 5000000 }, mana: { base: 10000000, atual: 5000000 } } });
        const r = await enviar('minha vida');
        expect(ultima(r).plano).toMatchObject({ id: 'vital' });
        await enviar('e a mana?', r);
        expect(ultima(r)).toMatchObject({ local: 'consulta', plano: { args: { vital: 'mana' } } });
        expect(ultima(r).texto).toContain('Mana');
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('frase sem resposta em "só local" aparece em "o que você não entendeu?"', async () => {
        preferir({ soLocal: true });
        const r = await enviar('o dragão de ontem era bonito');
        await enviar('o que você não entendeu?', r);
        expect(ultima(r).texto).toContain('- o dragão de ontem era bonito');
    });
});
