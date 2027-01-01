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
const enviar = async (texto, result = montar().result) => {
    await act(async () => { await result.current.enviarMensagem(texto); });
    return result;
};
const andar = async (r, textos) => { for (const t of textos) await enviar(t, r); };
const ultima = (r) => r.current.historico[r.current.historico.length - 1];
const cartoes = (r) => r.current.historico.flatMap(m => m.propostas || []);
const colado = (formato, itens) => JSON.stringify({ formato, itens });

beforeEach(() => {
    limparCacheReferencia();
    localStorage.clear();
    localStorage.setItem('rpgSextaFeira_preferencias', JSON.stringify({ soLocal: true }));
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
afterEach(() => { expect(chamarGemini).not.toHaveBeenCalled(); cleanup(); vi.restoreAllMocks(); });

describe('chat só local: criações novas', () => {
    it.each(['crie um item', 'crie um combo', 'crie um follow up'])('"%s" + cancelar não deixa cartão nem criação', async (t) => {
        const r = await enviar(t);
        expect(ultima(r).opcoes).toContain('Cancelar');
        await enviar('cancelar', r);
        expect(ultima(r).texto).toMatch(/cancelada/i);
        expect(ultima(r).criacao).toBeUndefined();
        expect(cartoes(r)).toHaveLength(0);
    });

    it('pergunta no meio não perde o que foi respondido', async () => {
        const r = await enviar('crie uma espada');
        await andar(r, ['Aurora', 'o que é isso?']);
        expect(ultima(r).criacao).toMatchObject({ tipo: 'item', etapa: 'raridade', dados: { nome: 'Aurora' } });
    });

    it('Follow Up completo vira um cartão', async () => {
        const r = await enviar('crie um follow up chamado Revide');
        await andar(r, ['Reação', 'A qualquer momento', 'Acerto +2']);
        expect(cartoes(r)).toHaveLength(1);
        expect(cartoes(r)[0]).toMatchObject({ tipo: 'followup', objeto: { nome: 'Revide', quando: 'qualquer' } });
    });

    it('item colado de outra IA vira cartão para o próprio jogador, sem aceitar alvo', async () => {
        const r = await enviar(colado('item-sexta', [{ nome: 'Orbe', tipo: 'artefato', alvo: 'Bruno', equipado: true }]));
        expect(cartoes(r)).toHaveLength(1);
        expect(cartoes(r)[0]).toMatchObject({ alvo: 'Ana', objeto: { nome: 'Orbe', equipado: false } });
    });

    it('vários Combos colados viram um cartão cada', async () => {
        const combo = (nome) => ({ nome, iniciador: { nome: 'Soco' }, passos: [{ nome: 'Chute' }] });
        const r = await enviar(colado('combo-sexta', [combo('Um'), combo('Dois')]));
        expect(cartoes(r).map(c => c.objeto.nome)).toEqual(['Um', 'Dois']);
    });

    it('JSON cortado devolve o erro e nenhum cartão', async () => {
        const r = await enviar('{"formato":"item-sexta","itens":[{"nome":"X",');
        expect(ultima(r).texto).toMatch(/cortado/);
        expect(cartoes(r)).toHaveLength(0);
    });

    it('jogador pedindo item para outro é recusado antes das perguntas', async () => {
        const r = await enviar('crie uma espada para Bruno');
        expect(ultima(r).texto).toMatch(/só o Mestre/);
        expect(ultima(r).criacao).toBeUndefined();
    });

    it('Mestre cria item para outro', async () => {
        useStore.setState({ isMestre: true });
        const r = await enviar('crie uma espada para Bruno');
        await andar(r, ['Aurora', 'rara', '✅ Criar já']);
        expect(cartoes(r)[0]).toMatchObject({ tipo: 'item', alvo: 'Bruno' });
    });

    it('Tier List pelo Poder sem ninguém com Poder não gera cartão', async () => {
        useStore.setState({ isMestre: true, personagens: {}, minhaFicha: {} });
        const r = await enviar('monte a tier list');
        expect(ultima(r).texto).toMatch(/Não consegui montar a Tier List/);
        expect(cartoes(r)).toHaveLength(0);
    });

    it('técnica segue como antes: cartão de magia', async () => {
        const r = await enviar('crie uma técnica de fogo chamada Pira');
        await andar(r, ['ataque', '✅ Criar já']);
        expect(cartoes(r)[0]).toMatchObject({ tipo: 'magia', objeto: { nome: 'Pira', elemento: 'Fogo' } });
    });
});
