import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn(), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn(), listarModelosGemini: vi.fn() }));
vi.mock('../../services/sextaFeiraDados', () => ({
    LIMITE_MENSAGENS_CHAT_SALVAS: 60,
    carregarChat: vi.fn(), salvarChat: vi.fn(), memorizarFato: vi.fn(),
    lerFichaReferencia: vi.fn(), guardarFichaReferencia: vi.fn(), apagarFichaReferencia: vi.fn(),
}));

import { AIChat } from './AIChat';
import { AIFormProvider, useAIForm, limparCacheReferencia } from './AIFormContext';
import useStore from '../../stores/useStore';
import * as dados from '../../services/sextaFeiraDados';
import { montarPromptCriacao } from '../../core/criacaoGuiada';

let api;
const Espia = () => { api = useAIForm(); return null; };
const montar = async () => { await act(async () => { render(<AIFormProvider><Espia /><AIChat /></AIFormProvider>); }); };
const enviar = async (t) => { await act(async () => { await api.enviarMensagem(t); }); };
const grupos = () => screen.queryAllByRole('group', { name: 'Respostas rápidas' });
const areaTransferencia = (valor) => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: valor });
beforeEach(() => {
    limparCacheReferencia();
    localStorage.clear();
    localStorage.setItem('rpgSextaFeira_preferencias', JSON.stringify({ soLocal: true }));
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    useStore.setState({ meuNome: 'Gm', minhaFicha: {}, isMestre: true, mesaId: 'M1', sextaFeiraConfig: {}, sextaFeiraMemoria: {}, personagens: {}, mapaSexta: null, loreCapitulosPresente: [], loreCapitulosFuturo: [] });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); delete navigator.clipboard; });

describe('copiar instrução de técnica', () => {
    it('o botão copia a instrução da técnica', async () => {
        useStore.setState({ isMestre: false, meuNome: 'Ana' });
        const writeText = vi.fn().mockResolvedValue();
        areaTransferencia({ writeText });
        await montar();
        await enviar('crie uma técnica de fogo');
        await enviar('📋 Instrução para outra IA');
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: '📋 Copiar instrução' })); });
        expect(writeText).toHaveBeenCalledWith(montarPromptCriacao(api.historico.at(-1).criacao));
        expect(writeText.mock.calls[0][0]).toContain('"tecnica-sexta"');
        expect(writeText.mock.calls[0][0]).toContain('de Fogo');
        expect(screen.getByRole('button', { name: '✅ Copiada' })).toBeTruthy();
    });
});
