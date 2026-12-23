import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, renderHook, screen, fireEvent, cleanup, act } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn(() => 'REF'), onValue: vi.fn(), set: vi.fn(), get: vi.fn(), update: vi.fn(), runTransaction: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('./AIFormContext', () => ({ useAIForm: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn(), listarModelosGemini: vi.fn() }));
vi.mock('../../services/sextaFeiraDados', () => ({
    LIMITE_MENSAGENS_CHAT_SALVAS: 60,
    carregarChat: vi.fn(), salvarChat: vi.fn(), carregarEventosFeedDesde: vi.fn(), carregarTranscricoesDesde: vi.fn(),
    memorizarFato: vi.fn(), apagarFato: vi.fn(), lerUltimoResumoEm: vi.fn(), gravarUltimoResumoEm: vi.fn(),
    lerFichaReferencia: vi.fn(), guardarFichaReferencia: vi.fn(), apagarFichaReferencia: vi.fn(), marcarAbasFichaReferencia: vi.fn(),
    carregarMecanicasPedidas: vi.fn(), registrarMecanicaPedida: vi.fn(), apagarMecanicaPedida: vi.fn(),
}));

import { AIConfig } from './AIConfig';
import { useAIForm } from './AIFormContext';
import useStore from '../../stores/useStore';
import * as dados from '../../services/sextaFeiraDados';
import { montarPromptTodas, montarPromptMecanica } from '../../core/mecanicasPedidas';

const pedidos = [
    { id: 'a', titulo: 'Ignora escudo', comoFunciona: 'fura', autor: 'Ana', onde: 'tecnica', em: 2 },
    { id: 'b', titulo: 'Clone', comoFunciona: 'copia', autor: 'Bruno', onde: 'poder', em: 1 },
];
let ctx, writeText;
const logar = (isMestre, meuNome) => { ctx.isMestre = isMestre; useStore.setState({ isMestre, meuNome, personagens: {} }); };
beforeEach(() => {
    ctx = {
        isMestre: true, sextaFeiraConfig: null, sextaFeiraMemoria: {}, dialogos: { confirmar: vi.fn(async () => true) },
        carregarReferencia: vi.fn(async () => null),
        carregarMecanicas: vi.fn(async () => pedidos),
        apagarMecanica: vi.fn(async () => true),
    };
    useAIForm.mockImplementation(() => ctx);
    writeText = vi.fn().mockResolvedValue();
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    logar(true, 'Mestre');
});
afterEach(cleanup);
const montar = async () => { await act(async () => { render(<AIConfig />); }); };
const clicar = async (el) => { await act(async () => { fireEvent.click(el); }); };

describe('Mecânicas pedidas na tela', () => {
    it('"Feita" pede confirmação: cancelar não apaga', async () => {
        ctx.dialogos.confirmar.mockResolvedValueOnce(false);
        await montar();
        await clicar(screen.getAllByText('✓ Feita')[0]);
        expect(ctx.dialogos.confirmar).toHaveBeenCalled();
        expect(ctx.apagarMecanica).not.toHaveBeenCalled();
    });
    it('mostra contagem e itens', async () => {
        await montar();
        expect(screen.getByText('📝 Mecânicas pedidas (2)')).toBeTruthy();
        expect(screen.getByText('Ignora escudo')).toBeTruthy();
        expect(screen.getByText('Clone')).toBeTruthy();
    });
    it('vazio', async () => {
        ctx.carregarMecanicas = vi.fn(async () => []);
        await montar();
        expect(screen.getByText('Nenhuma mecânica pedida ainda.')).toBeTruthy();
        expect(screen.queryByText('📋 Copiar prompt de tudo')).toBeNull();
    });
    it('falha ao carregar não quebra', async () => {
        ctx.carregarMecanicas = vi.fn(async () => { throw new Error('x'); });
        await montar();
        expect(screen.getByText('Nenhuma mecânica pedida ainda.')).toBeTruthy();
    });
    it('copiar tudo e copiar um', async () => {
        await montar();
        await clicar(screen.getByText('📋 Copiar prompt de tudo'));
        expect(writeText).toHaveBeenLastCalledWith(montarPromptTodas(pedidos));
        expect(screen.getByRole('status').textContent).toContain('Prompt de 2 mecânicas copiado');
        await clicar(screen.getAllByText('📋 Copiar prompt')[1]);
        expect(writeText).toHaveBeenLastCalledWith(montarPromptMecanica(pedidos[1]));
    });
    it('clipboard bloqueado cai no execCommand; falhando, avisa', async () => {
        writeText.mockRejectedValue(new Error('negado'));
        document.execCommand = vi.fn(() => false);
        await montar();
        await clicar(screen.getByText('📋 Copiar prompt de tudo'));
        expect(screen.getByRole('status').textContent).toContain('Não consegui copiar');
        expect(document.querySelector('textarea.sexta-copiar-oculto')).toBeNull();
        delete document.execCommand;
    });
    it('Mestre vê "Feita" em todos, apaga e recarrega', async () => {
        await montar();
        expect(screen.getAllByText('✓ Feita')).toHaveLength(2);
        ctx.carregarMecanicas.mockResolvedValue([pedidos[1]]);
        await clicar(screen.getAllByText('✓ Feita')[0]);
        expect(ctx.apagarMecanica).toHaveBeenCalledWith(pedidos[0]);
        expect(ctx.carregarMecanicas).toHaveBeenCalledTimes(2);
        expect(screen.queryByText('Ignora escudo')).toBeNull();
        expect(screen.getByText('📝 Mecânicas pedidas (1)')).toBeTruthy();
    });
    it('apagar recusado: avisa e não recarrega', async () => {
        ctx.apagarMecanica.mockResolvedValue(false);
        await montar();
        await clicar(screen.getAllByText('✓ Feita')[0]);
        expect(ctx.carregarMecanicas).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('status').textContent).toContain('Não consegui tirar da lista');
    });
    it('jogador vê a lista e só "Feita" no próprio pedido', async () => {
        logar(false, 'Bruno');
        await montar();
        expect(screen.getByText('📝 Mecânicas pedidas (2)')).toBeTruthy();
        const botoes = screen.getAllByText('✓ Feita');
        expect(botoes).toHaveLength(1);
        await clicar(botoes[0]);
        expect(ctx.apagarMecanica).toHaveBeenCalledWith(pedidos[1]);
    });
});

describe('AIFormContext: carregar e apagar mecânicas', () => {
    const montarCtx = async () => {
        const real = await vi.importActual('./AIFormContext');
        return renderHook(() => real.useAIForm(), { wrapper: ({ children }) => <real.AIFormProvider>{children}</real.AIFormProvider> });
    };
    beforeEach(() => {
        localStorage.clear();
        Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
        dados.carregarChat.mockResolvedValue(null);
        dados.salvarChat.mockResolvedValue();
        dados.apagarMecanicaPedida.mockResolvedValue();
        useStore.setState({ meuNome: 'Ana', minhaFicha: {}, isMestre: false, mesaId: 'M1', sextaFeiraConfig: null, sextaFeiraMemoria: {}, personagens: {}, loreCapitulosPresente: [], loreCapitulosFuturo: [] });
    });
    it('jogador só apaga o próprio; lista filtrada; falhas viram false/[]', async () => {
        dados.carregarMecanicasPedidas.mockResolvedValue({ a: pedidos[0], x: { titulo: 'sem corpo' } });
        const { result } = await montarCtx();
        expect((await result.current.carregarMecanicas()).map(p => p.id)).toEqual(['a']);
        expect(await result.current.apagarMecanica(pedidos[1])).toBe(false);
        expect(await result.current.apagarMecanica({ id: 'z' })).toBe(false);
        expect(dados.apagarMecanicaPedida).not.toHaveBeenCalled();
        expect(await result.current.apagarMecanica(pedidos[0])).toBe(true);
        expect(dados.apagarMecanicaPedida).toHaveBeenCalledWith('M1', 'a');
        dados.apagarMecanicaPedida.mockRejectedValue(new Error('x'));
        expect(await result.current.apagarMecanica(pedidos[0])).toBe(false);
        dados.carregarMecanicasPedidas.mockRejectedValue(new Error('x'));
        expect(await result.current.carregarMecanicas()).toEqual([]);
    });
});
