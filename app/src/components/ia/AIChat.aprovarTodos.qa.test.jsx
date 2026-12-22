import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));
vi.mock('../../services/sextaFeiraDados', () => ({
    LIMITE_MENSAGENS_CHAT_SALVAS: 60,
    carregarChat: vi.fn(), salvarChat: vi.fn(),
    carregarEventosFeedDesde: vi.fn(), carregarTranscricoesDesde: vi.fn(),
    memorizarFato: vi.fn(), apagarFato: vi.fn(), lerUltimoResumoEm: vi.fn(), gravarUltimoResumoEm: vi.fn(),
    anexarNaFicha: vi.fn(), enviarPendente: vi.fn(), registrarDecisao: vi.fn(), reivindicarPendente: vi.fn(),
}));
const ctx = vi.hoisted(() => ({ atual: null }));
vi.mock('./AIFormContext', async (orig) => ({ ...(await orig()), useAIForm: () => ctx.atual }));

import { AIChat } from './AIChat';

// Contexto falso: só o que o chat lê.
function contexto(propostas, over = {}) {
    return {
        chatRef: { current: null }, fileInputRef: { current: null }, historico: [{ role: 'ai', texto: 'Preparei.', propostas }],
        meuNome: 'Mestre', isMestre: true, carregando: false, mensagem: '', preferencias: {}, propostasParciais: [],
        aprovarTodasPropostas: vi.fn(async () => propostas.length),
        setMensagem: vi.fn(), enviarMensagem: vi.fn(), handleKeyDown: vi.fn(), limparChat: vi.fn(), setVerTela: vi.fn(),
        setArquivoTexto: vi.fn(), setNomeArquivo: vi.fn(), handleArquivoSelecionado: vi.fn(), alternarPreferencia: vi.fn(),
        aplicarProposta: vi.fn(), enviarPropostaParaAprovacao: vi.fn(), descartarProposta: vi.fn(), desfazerProposta: vi.fn(), tirarRegraDaProposta: vi.fn(),
        ...over,
    };
}
const cartao = (id, estado = 'nova') => ({ id, estado, tipo: 'magia', alvo: 'Mestre', avisos: [], quantidade: 1, objeto: { nome: `T ${id}`, elemento: 'Fogo' } });
const botao = () => document.querySelector('.sexta-aprovar-todos button');
const montar = (c) => { ctx.atual = c; return render(<AIChat />); };
afterEach(() => cleanup());

describe('AprovarTodos', () => {
    it.each([
        ['um cartão novo', [cartao('a')]],
        ['um novo e outros resolvidos', [cartao('a'), cartao('b', 'aplicada'), cartao('c', 'descartada')]],
        ['nenhum cartão', []],
    ])('não aparece com %s', (_n, lista) => {
        montar(contexto(lista));
        expect(botao()).toBeNull();
    });
    it('Mestre: "Aprovar todos (N)" conta só os novos (sem estado = novo) e chama com o índice', async () => {
        const c = contexto([cartao('a'), { ...cartao('b'), estado: undefined }, cartao('c', 'aplicada')], { podeAplicar: () => true });
        montar(c);
        expect(botao().textContent).toBe('✅ Aprovar todos (2)');
        await act(async () => { fireEvent.click(botao()); });
        expect(c.aprovarTodasPropostas).toHaveBeenCalledTimes(1);
        expect(c.aprovarTodasPropostas).toHaveBeenCalledWith(0);
    });
    it('jogador sem cartão direto: "Enviar todos ao Mestre (N)"', () => {
        montar(contexto([cartao('a'), cartao('b'), cartao('c')], { isMestre: false, meuNome: 'Ana', podeAplicar: () => false }));
        expect(botao().textContent).toBe('📨 Enviar todos ao Mestre (3)');
        expect(screen.getByText('Cada cartão vai para o Mestre aprovar.')).toBeTruthy();
    });
    it('jogador com algum direto: rótulo de aprovar', () => {
        montar(contexto([cartao('a'), cartao('b')], { isMestre: false, podeAplicar: (p) => p.id === 'a' }));
        expect(botao().textContent).toBe('✅ Aprovar todos (2)');
    });
    it('desabilitado enquanto aprova (um clique só) e volta depois; desabilitado com resposta carregando', async () => {
        let soltar;
        const c = contexto([cartao('a'), cartao('b')], { aprovarTodasPropostas: vi.fn(() => new Promise(r => { soltar = r; })) });
        montar(c);
        await act(async () => { fireEvent.click(botao()); });
        expect(botao().disabled).toBe(true);
        fireEvent.click(botao());
        expect(c.aprovarTodasPropostas).toHaveBeenCalledTimes(1);
        await act(async () => { soltar(2); });
        expect(botao().disabled).toBe(false);
        cleanup();
        montar(contexto([cartao('a'), cartao('b')], { carregando: true }));
        expect(botao().disabled).toBe(true);
    });
});
