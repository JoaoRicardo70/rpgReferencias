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

const so = () => preferir({ soLocal: true });
const andar = async (r, textos) => { for (const t of textos) await enviar(t, r); };
const cartoes = (r) => r.current.historico.flatMap(m => m.propostas || []);
const COMPLETA = 'crie uma técnica de fogo chamada Sol Rubro, forte, alcance 6, queimado';
const criar = async () => {
    const r = await enviar(COMPLETA);
    if (ultima(r).criacao) await enviar('✅ Criar já', r);
    return r;
};
const COLADA = JSON.stringify({ formato: 'tecnica-sexta', itens: [{ nome: 'Muro', elemento: 'Gelo', dadosExtraQtd: 4, dadosExtraFaces: 10 }, { nome: 'Lança', elemento: 'Gelo', dadosExtraQtd: 5, dadosExtraFaces: 10 }] }, null, 2);

describe('criação guiada no chat (jogador, só local)', () => {
    it('perguntas até o fim: um cartão novo e a IA não é chamada', async () => {
        so();
        const r = await enviar('crie uma técnica');
        expect(ultima(r).criacao).toMatchObject({ tipo: 'magia', etapa: 'elemento' });
        await andar(r, ['Fogo', 'Ataque', 'Sol Rubro', 'Forte', 'Alcance 6', 'Nenhum', 'Escreve você']);
        expect(cartoes(r)).toHaveLength(1);
        expect(cartoes(r)[0]).toMatchObject({ tipo: 'magia', estado: 'nova', objeto: { nome: 'Sol Rubro', elemento: 'Fogo' } });
        expect(ultima(r).criacao).toBeUndefined();
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('"Mais forte" gera a v2 e o antigo vira substituída', async () => {
        so();
        const r = await criar();
        const antes = cartoes(r)[0];
        expect(ultima(r).opcoes).toContain('Mais forte');
        await enviar('Mais forte', r);
        const [v1, v2] = cartoes(r);
        expect(cartoes(r)).toHaveLength(2);
        expect(v1.estado).toBe('substituida');
        expect(v2).toMatchObject({ estado: 'nova', versao: 2 });
        expect(v2.objeto.dadosExtraQtd).toBeGreaterThan(antes.objeto.dadosExtraQtd);
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('ajustar algo da ficha pelo nome gera cartão de edição', async () => {
        so();
        useStore.setState({ minhaFicha: { ataquesElementais: [{ id: 't1', nome: 'Bola Ardente', elemento: 'Fogo', dadosExtraQtd: 2, dadosExtraFaces: 10, alcanceQuad: 6 }] } });
        const r = await enviar('aumenta o alcance da Bola Ardente para 12');
        expect(cartoes(r)).toHaveLength(1);
        expect(cartoes(r)[0].edicao).toMatchObject({ id: 't1', nome: 'Bola Ardente' });
        expect(cartoes(r)[0].objeto.alcanceQuad).toBe(12);
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('pergunta no meio é respondida e a criação continua', async () => {
        so();
        const r = await enviar('crie uma técnica');
        await enviar('de quem é a vez?', r);
        expect(ultima(r).texto).toContain('Voltando à criação');
        expect(ultima(r).criacao.etapa).toBe('elemento');
        await enviar('qual o sentido de tudo isso?', r);
        expect(ultima(r).texto).toContain('no meio da criação');
        await enviar('Gelo', r);
        expect(ultima(r).criacao.dados.elemento).toBe('Gelo');
        await enviar('Cancelar', r);
        expect(ultima(r).texto).toContain('cancelada');
        expect(cartoes(r)).toHaveLength(0);
    });
    it('JSON colado: cartões e texto curto na conversa', async () => {
        so();
        const r = await enviar(COLADA);
        expect(r.current.historico.at(-2)).toMatchObject({ role: 'user', texto: '📥 Criação colada da outra IA' });
        expect(cartoes(r).map(c => c.objeto.nome)).toEqual(['Muro', 'Lança']);
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('jogador não cria para outro personagem', async () => {
        so();
        const r = await enviar(`${COMPLETA.replace(', forte', ' para o Bruno, forte')}`);
        if (ultima(r).criacao) await enviar('✅ Criar já', r);
        expect(cartoes(r)).toHaveLength(0);
        expect(ultima(r).texto).toContain('próprio personagem');
    });
});

describe('com a IA ligada e sem chave', () => {
    it('"crie uma técnica de fogo" vai para a IA', async () => {
        const r = await enviar('crie uma técnica de fogo');
        expect(chamarGemini).toHaveBeenCalledTimes(1);
        expect(ultima(r).criacao).toBeUndefined();
    });
    it('"sem ia" resolve aqui', async () => {
        const r = await enviar('crie uma técnica de fogo sem ia');
        expect(ultima(r).criacao).toMatchObject({ tipo: 'magia' });
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('cartão local aceita "mais forte"; outro assunto vai para a IA', async () => {
        const r = await enviar(`${COMPLETA} sem ia`);
        await enviar('✅ Criar já', r);
        expect(cartoes(r)).toHaveLength(1);
        await enviar('mais forte', r);
        expect(cartoes(r).map(c => c.estado)).toEqual(['substituida', 'nova']);
        expect(chamarGemini).not.toHaveBeenCalled();
        await enviar('me conta uma piada sobre dragões', r);
        expect(chamarGemini).toHaveBeenCalledTimes(1);
        expect(cartoes(r)).toHaveLength(2);
        await enviar('mais forte', r); // a IA respondeu no meio: agora é com ela
        expect(chamarGemini).toHaveBeenCalledTimes(2);
    });
    it('sem chave a criação funciona', async () => {
        semChave();
        const r = await criar();
        expect(cartoes(r)).toHaveLength(1);
        expect(r.current.historico.some(m => m.role === 'erro')).toBe(false);
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('Mestre: o fluxo de NPC continua funcionando', async () => {
        so();
        useStore.setState({ isMestre: true, meuNome: 'Gm' });
        const r = await enviar('crie Shoto');
        expect(ultima(r).criacao).toMatchObject({ tipo: 'npc' });
        await andar(r, ['perguntas', 'Forte', '✅ Criar já']);
        expect(cartoes(r)).toHaveLength(1);
        expect(cartoes(r)[0].tipo).toBe('npc');
    });
    it('Mestre cria para outro personagem', async () => {
        so();
        useStore.setState({ isMestre: true, meuNome: 'Gm' });
        const r = await enviar(COMPLETA.replace(', forte', ' para o Bruno, forte'));
        if (ultima(r).criacao) await enviar('✅ Criar já', r);
        expect(cartoes(r)[0]).toMatchObject({ tipo: 'magia', alvo: 'Bruno' });
    });
});
