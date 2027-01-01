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
import { montarPromptNpc } from '../../core/npcGuiado';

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

describe('respostas rápidas do NPC', () => {
    it('chips só na última mensagem e o clique envia a opção', async () => {
        await montar();
        await enviar('crie Shoto');
        expect(grupos()).toHaveLength(1);
        await act(async () => { fireEvent.click(within(grupos()[0]).getByText('📝 Perguntas')); });
        expect(api.historico.at(-2)).toMatchObject({ role: 'user', texto: '📝 Perguntas' });
        expect(grupos()).toHaveLength(1);
        expect(screen.queryByRole('button', { name: '📝 Perguntas' })).toBeNull();
        expect(within(grupos()[0]).getByText('Chefe')).toBeTruthy();
    });
    it('cancelar remove os chips', async () => {
        await montar();
        await enviar('crie Shoto');
        await enviar('cancelar');
        expect(grupos()).toHaveLength(0);
    });
});

describe('copiar instrução', () => {
    const irAteColar = async () => { await montar(); await enviar('crie Shoto'); await enviar('instrução'); };
    const clicar = () => act(async () => { fireEvent.click(screen.getByRole('button', { name: '📋 Copiar instrução' })); });

    it('copia para a área de transferência', async () => {
        const writeText = vi.fn().mockResolvedValue();
        areaTransferencia({ writeText });
        await irAteColar();
        await clicar();
        expect(writeText).toHaveBeenCalledWith(montarPromptNpc({ nome: 'Shoto', modo: 'instrucao' }));
        expect(screen.getByRole('button', { name: '✅ Copiada' })).toBeTruthy();
        expect(screen.queryByLabelText('Instrução para a outra IA')).toBeNull();
    });
    it.each([['sem área de transferência', undefined], ['área de transferência recusa', { writeText: () => Promise.reject(new Error('negado')) }]])('%s: mostra o texto', async (_, valor) => {
        areaTransferencia(valor);
        await irAteColar();
        await clicar();
        const campo = screen.getByLabelText('Instrução para a outra IA');
        expect(campo.value).toContain('"formato": "npc-sexta"');
        expect(campo.value).toContain('**Shoto**');
        expect(campo.readOnly).toBe(true);
    });
});
