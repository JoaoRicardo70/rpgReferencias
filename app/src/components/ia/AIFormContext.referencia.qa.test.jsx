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
import { MAX_FICHA_REFERENCIA } from '../../core/fichaReferencia';

const montar = () => renderHook(() => useAIForm(), { wrapper: ({ children }) => <AIFormProvider>{children}</AIFormProvider> });

beforeEach(() => {
    // A cópia baixada da ficha é compartilhada na página: cada teste começa sem ela.
    limparCacheReferencia();
    localStorage.clear();
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    chamarGemini.mockReset().mockResolvedValue('r');
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.guardarFichaReferencia.mockResolvedValue();
    dados.apagarFichaReferencia.mockResolvedValue();
    dados.lerFichaReferencia.mockResolvedValue({ texto: '# A\nx\n# B\ny\n# C\nz' });
    useStore.setState({
        meuNome: 'Ana', minhaFicha: {}, isMestre: false, mesaId: 'M1', sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' },
        sextaFeiraMemoria: {}, personagens: { Bruno: {} }, loreCapitulosPresente: [], loreCapitulosFuturo: [],
    });
});
afterEach(() => cleanup());

describe('permissões da ficha de referência', () => {
    it('jogador: só a própria', async () => {
        const { result } = montar();
        expect(await result.current.carregarReferencia('Bruno')).toBeNull();
        expect((await result.current.guardarReferencia('Bruno', 'x')).ok).toBe(false);
        expect(await result.current.removerReferencia('Bruno')).toBe(false);
        expect(dados.lerFichaReferencia).not.toHaveBeenCalled();
        expect(dados.guardarFichaReferencia).not.toHaveBeenCalled();
        expect(dados.apagarFichaReferencia).not.toHaveBeenCalled();
        expect(await result.current.carregarReferencia('Ana')).toBeTruthy();
        expect((await result.current.guardarReferencia('Ana', ' oi\r\nx ')).ok).toBe(true);
        expect(dados.guardarFichaReferencia).toHaveBeenCalledWith('M1', 'Ana', { texto: 'oi\nx', autor: 'Ana' });
        expect(await result.current.removerReferencia('Ana')).toBe(true);
    });
    it('Mestre: qualquer um', async () => {
        useStore.setState({ isMestre: true });
        const { result } = montar();
        expect(await result.current.carregarReferencia('Bruno')).toBeTruthy();
        expect((await result.current.guardarReferencia('Bruno', 'x')).ok).toBe(true);
        expect(await result.current.removerReferencia('Bruno')).toBe(true);
    });
    it('cortado, vazio e falhas do banco', async () => {
        const { result } = montar();
        expect(await result.current.guardarReferencia('Ana', 'a'.repeat(MAX_FICHA_REFERENCIA + 5))).toMatchObject({ ok: true, cortado: true, tamanho: MAX_FICHA_REFERENCIA, tamanhoOriginal: MAX_FICHA_REFERENCIA + 5 });
        expect((await result.current.guardarReferencia('Ana', '  ')).ok).toBe(false);
        dados.guardarFichaReferencia.mockRejectedValue(new Error('x'));
        dados.apagarFichaReferencia.mockRejectedValue(new Error('x'));
        dados.lerFichaReferencia.mockRejectedValue(new Error('x'));
        expect((await result.current.guardarReferencia('Ana', 'x')).ok).toBe(false);
        expect(await result.current.removerReferencia('Ana')).toBe(false);
        expect(await result.current.carregarReferencia('Ana')).toBeNull();
    });
});

describe('ler_ficha_referencia nas declarações', () => {
    it.each([true, false])('Dados da mesa = %s: declarada e executa', async (mesa) => {
        localStorage.setItem('rpgSextaFeira_preferencias', JSON.stringify({ mesa }));
        const { result } = montar();
        await act(async () => { await result.current.enviarMensagem('o reino caiu'); });
        const { declaracoes, executar } = chamarGemini.mock.calls[0][0].ferramentas;
        expect(declaracoes.filter(d => d.name === 'ler_ficha_referencia')).toHaveLength(1);
        expect(await executar('ler_ficha_referencia', {})).toMatchObject({ alvo: 'Ana', total: 3 });
        expect(dados.lerFichaReferencia).toHaveBeenCalledWith('M1', 'Ana');
        expect((await executar('ler_ficha_referencia', { alvo: 'Bruno' })).erro).toBeTruthy();
    });
});
