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
import { consultarRegrasDaMesa } from '../../core/regrasMesaSexta';

const montar = () => renderHook(() => useAIForm(), { wrapper: ({ children }) => <AIFormProvider>{children}</AIFormProvider> });
const enviarEPegar = async (mesa) => {
    localStorage.setItem('rpgSextaFeira_preferencias', JSON.stringify({ mesa }));
    const { result } = montar();
    await act(async () => { await result.current.enviarMensagem('qual a melhor energia flexível contra ele?'); });
    return chamarGemini.mock.calls[0][0];
};

beforeEach(() => {
    limparCacheReferencia();
    localStorage.clear();
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    chamarGemini.mockReset().mockResolvedValue('r');
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    useStore.setState({
        meuNome: 'Ana', minhaFicha: {}, isMestre: false, mesaId: 'M1', sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' },
        sextaFeiraMemoria: {}, personagens: { Bruno: {} }, loreCapitulosPresente: [], loreCapitulosFuturo: [],
    });
});
afterEach(() => cleanup());

describe('consultar_regras nas declarações da conversa', () => {
    it.each([true, false])('Dados da mesa = %s: declarada uma vez e executa', async (mesa) => {
        const { ferramentas } = await enviarEPegar(mesa);
        expect(ferramentas.declaracoes.filter(d => d.name === 'consultar_regras')).toHaveLength(1);
        expect(await ferramentas.executar('consultar_regras', { tema: 'energia' })).toEqual(consultarRegrasDaMesa('energia'));
        expect(await ferramentas.executar('consultar_regras', {})).toEqual(consultarRegrasDaMesa(''));
    });
    it('Dados da mesa desligado: outras ferramentas de leitura da mesa continuam recusadas', async () => {
        const { ferramentas } = await enviarEPegar(false);
        expect(ferramentas.declaracoes.some(d => d.name === 'consultar_ficha')).toBe(false);
        expect((await ferramentas.executar('consultar_ficha', { nome: 'Ana' })).erro).toMatch(/desligados/);
    });
    it('Dados da mesa desligado: o prompt ainda traz a linha REGRAS NOVAS', async () => {
        const { systemInstruction } = await enviarEPegar(false);
        expect(systemInstruction).toContain('- REGRAS NOVAS');
        expect(systemInstruction).toContain('NÃO tem acesso aos dados da mesa');
    });
    it('jogador (não Mestre) recebe consultar_regras', async () => {
        const { ferramentas } = await enviarEPegar(true);
        expect(ferramentas.declaracoes.map(d => d.name)).toContain('consultar_regras');
    });
});
