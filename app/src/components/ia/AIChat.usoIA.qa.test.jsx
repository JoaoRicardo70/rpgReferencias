import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, act, cleanup, screen } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn(), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn(() => 'erro'), listarModelosGemini: vi.fn() }));
vi.mock('../../services/sextaFeiraDados', () => ({
    LIMITE_MENSAGENS_CHAT_SALVAS: 60,
    carregarChat: vi.fn(), salvarChat: vi.fn(),
    carregarEventosFeedDesde: vi.fn(), carregarTranscricoesDesde: vi.fn(),
    memorizarFato: vi.fn(), apagarFato: vi.fn(),
    lerUltimoResumoEm: vi.fn(), gravarUltimoResumoEm: vi.fn(),
}));

import { AIChat } from './AISubComponents';
import { AIFormProvider } from './AIFormContext';
import { registrarPedidoIA, marcarSemCota } from '../../services/cotaIA';
import useStore from '../../stores/useStore';
import * as dados from '../../services/sextaFeiraDados';

const painel = async () => {
    await act(async () => { render(<AIFormProvider><AIChat /></AIFormProvider>); });
    return screen.getByText('🧠 IA usada hoje').parentElement;
};
const linhas = (p) => [...p.querySelectorAll('.sexta-painel-linha')].map(l => [...l.children].map(c => c.textContent).join('|'));

beforeEach(() => {
    localStorage.clear();
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    useStore.setState({
        meuNome: 'Ana', minhaFicha: {}, isMestre: false, mesaId: 'M1', sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, sextaFeiraMemoria: {},
        personagens: {}, cenario: null, loreCapitulosPresente: [], loreCapitulosFuturo: [],
    });
});
afterEach(() => cleanup());

describe('painel "IA usada hoje"', () => {
    it('sem pedidos', async () => { expect(linhas(await painel())).toEqual(['Nenhum pedido']); });
    it('com pedidos, por tipo', async () => {
        ['conversa', 'conversa', 'voz'].forEach(t => registrarPedidoIA(t));
        expect(linhas(await painel())).toEqual(['💬 Conversa|2', '🔊 Voz|1']);
    });
    it('cota acabada', async () => {
        registrarPedidoIA('conversa');
        marcarSemCota('K', Date.now() + 120000);
        expect(linhas(await painel())).toEqual(['💬 Conversa|1', '⏳ Cota acabou|volta em 2 min']);
    });
    it('cota de outra chave não aparece', async () => {
        marcarSemCota('OUTRA', Date.now() + 120000);
        expect(linhas(await painel())).toEqual(['Nenhum pedido']);
    });
});
