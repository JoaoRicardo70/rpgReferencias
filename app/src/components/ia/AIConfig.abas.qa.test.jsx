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
}));

import { AIConfig } from './AIConfig';
import { useAIForm } from './AIFormContext';
import useStore from '../../stores/useStore';
import * as dados from '../../services/sextaFeiraDados';

let ctx;
const texto = '# Fogo\nx\n# Água\ny\n# Terra\nz\nPoder: Fenix\nchama';
beforeEach(() => {
    ctx = {
        isMestre: true, sextaFeiraConfig: null, sextaFeiraMemoria: {}, dialogos: { confirmar: vi.fn().mockResolvedValue(true) },
        carregarReferencia: vi.fn(async (nome) => (nome === 'Mestre' ? { texto } : { texto: '# Gelo\nx' })),
        guardarReferencia: vi.fn().mockResolvedValue({ ok: true }),
        removerReferencia: vi.fn().mockResolvedValue(true),
        marcarAbasReferencia: vi.fn().mockResolvedValue(true),
    };
    useAIForm.mockImplementation(() => ctx);
    useStore.setState({ isMestre: true, meuNome: 'Mestre', personagens: { Bruno: {} } });
    vi.useFakeTimers();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });
const montar = async () => { await act(async () => { render(<AIConfig />); }); };
const marcar = (n) => fireEvent.click(screen.getByLabelText(`Marcar ${n} como aba do Docs`));
const passar = (ms = 600) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const pressionadas = () => document.querySelectorAll('.sexta-referencia-marcar[aria-pressed="true"]').length;
const digitar = (v) => {
    fireEvent.change(screen.getByLabelText('Nome de uma aba do Docs'), { target: { value: v } });
    fireEvent.click(screen.getByText('📂 Adicionar aba'));
};

describe('abas 📂 na tela', () => {
    it('vários cliques rápidos → uma chamada com a lista final', async () => {
        await montar();
        marcar('Fogo'); await passar(300); marcar('Água'); marcar('Terra');
        fireEvent.click(screen.getByLabelText('Desmarcar Água como aba'));
        expect(ctx.marcarAbasReferencia).not.toHaveBeenCalled();
        await passar();
        expect(ctx.marcarAbasReferencia.mock.calls).toEqual([['Mestre', ['Fogo', 'Terra']]]);
        expect(pressionadas()).toBe(2);
        expect(screen.getByRole('status').textContent).toContain('2 abas marcadas');
    });
    it('clique com salvamento em andamento não se perde', async () => {
        let soltar;
        ctx.marcarAbasReferencia.mockImplementationOnce(() => new Promise(r => { soltar = r; }));
        await montar();
        marcar('Fogo'); await passar();
        marcar('Água');
        await act(async () => { soltar(true); });
        expect(pressionadas()).toBe(2);
        await passar();
        expect(ctx.marcarAbasReferencia.mock.calls[1]).toEqual(['Mestre', ['Fogo', 'Água']]);
        expect(pressionadas()).toBe(2);
    });
    it('falha ao salvar mostra erro', async () => {
        ctx.marcarAbasReferencia.mockResolvedValue(false);
        await montar();
        marcar('Fogo'); await passar();
        expect(screen.getByRole('status').textContent).toContain('Não consegui salvar as abas');
    });
    it('chip desmarca', async () => {
        await montar();
        marcar('Fogo'); await passar();
        fireEvent.click(screen.getByLabelText('Desmarcar a aba Fogo'));
        await passar();
        expect(ctx.marcarAbasReferencia).toHaveBeenLastCalledWith('Mestre', []);
        expect(pressionadas()).toBe(0);
    });
    it('nome digitado: só entra se existir na ficha', async () => {
        await montar();
        digitar('Não Existe');
        expect(screen.getByRole('status').textContent).toContain('⚠️ Não achei');
        await passar();
        expect(ctx.marcarAbasReferencia).not.toHaveBeenCalled();
        digitar('poder: fenix'); await passar();
        expect(ctx.marcarAbasReferencia).toHaveBeenCalledWith('Mestre', ['poder: fenix']);
        expect(screen.getByLabelText('Desmarcar a aba poder: fenix')).toBeTruthy();
    });
    it('trocar de personagem salva o pendente para quem era e zera a lista', async () => {
        await montar();
        marcar('Fogo');
        await act(async () => { fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Bruno' } }); });
        expect(ctx.marcarAbasReferencia.mock.calls).toEqual([['Mestre', ['Fogo']]]);
        expect(pressionadas()).toBe(0);
        expect(screen.queryByRole('group', { name: 'Abas marcadas' })).toBeNull();
        marcar('Gelo'); await passar();
        expect(ctx.marcarAbasReferencia).toHaveBeenLastCalledWith('Bruno', ['Gelo']);
    });
    it('apagar a ficha cancela o salvamento pendente', async () => {
        await montar();
        marcar('Fogo');
        await act(async () => { fireEvent.click(screen.getByText('🗑️ Apagar')); });
        await passar(2000);
        expect(ctx.removerReferencia).toHaveBeenCalledWith('Mestre');
        expect(ctx.marcarAbasReferencia).not.toHaveBeenCalled();
    });
});

describe('AIFormContext.marcarAbasReferencia', () => {
    let real;
    const montarCtx = async () => {
        real = await vi.importActual('./AIFormContext');
        real.limparCacheReferencia();
        return renderHook(() => real.useAIForm(), { wrapper: ({ children }) => <real.AIFormProvider>{children}</real.AIFormProvider> });
    };
    beforeEach(() => {
        vi.useRealTimers();
        localStorage.clear();
        Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
        dados.carregarChat.mockResolvedValue(null);
        dados.salvarChat.mockResolvedValue();
        dados.marcarAbasFichaReferencia.mockResolvedValue();
        useStore.setState({ meuNome: 'Ana', minhaFicha: {}, isMestre: false, mesaId: 'M1', sextaFeiraConfig: null, sextaFeiraMemoria: {}, personagens: {}, loreCapitulosPresente: [], loreCapitulosFuturo: [] });
    });
    it('jogador só a própria; normaliza; falha do banco → false', async () => {
        const { result } = await montarCtx();
        expect(await result.current.marcarAbasReferencia('Bruno', ['A'])).toBe(false);
        expect(dados.marcarAbasFichaReferencia).not.toHaveBeenCalled();
        expect(await result.current.marcarAbasReferencia('Ana', ['A', 'a:', '', 'B'])).toBe(true);
        expect(dados.marcarAbasFichaReferencia).toHaveBeenCalledWith('M1', 'Ana', ['A', 'B']);
        dados.marcarAbasFichaReferencia.mockRejectedValue(new Error('x'));
        expect(await result.current.marcarAbasReferencia('Ana', ['A'])).toBe(false);
    });
});
