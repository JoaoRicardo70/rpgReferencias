import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, act, cleanup, fireEvent } from '@testing-library/react';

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
    lerFichaReferencia: vi.fn(), guardarFichaReferencia: vi.fn(), apagarFichaReferencia: vi.fn(),
}));

import { AIChat } from './AISubComponents';
import { AIFormProvider, useAIForm } from './AIFormContext';
import useStore from '../../stores/useStore';
import * as dados from '../../services/sextaFeiraDados';
import { chamarGemini } from '../../services/sextaFeiraIA';
import { reiniciarChamadaParaTeste } from '../../services/chamadaSexta';

let ctx;
const Espia = () => { ctx = useAIForm(); return null; };
const montar = async () => { let r; await act(async () => { r = render(<AIFormProvider><Espia /><AIChat /></AIFormProvider>); }); return r; };
const perguntar = async (t) => { await act(async () => { await ctx.enviarMensagem(t); }); };
const ultima = () => ctx.historico[ctx.historico.length - 1];
const grupos = () => screen.queryAllByRole('group', { name: 'Respostas rápidas' });
const falha = () => chamarGemini.mockRejectedValue(Object.assign(new Error('instável'), { status: 503 }));
const VAGA = 'viu as mudanças que fizeram ali na semana passada?';
const originais = globalThis.__NOVIDADES__;
let recos;
class FakeReco { constructor() { this.start = vi.fn(); this.stop = vi.fn(); this.abort = vi.fn(); recos.push(this); } }

beforeEach(() => {
    recos = [];
    localStorage.clear();
    window.SpeechRecognition = FakeReco;
    globalThis.__NOVIDADES__ = [
        { data: new Date().toISOString(), autor: 'natsuackermann', titulo: 'SEGREDO do Kage no mapa', descricao: 'DESCRICAO SECRETA' },
        { data: new Date().toISOString(), autor: 'JoaoRicardo70', titulo: '<img src=x onerror=alert(1)> [link](javascript:alert(1))' },
    ];
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    chamarGemini.mockReset().mockResolvedValue('resposta da IA');
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    useStore.setState({
        meuNome: 'Ana', minhaFicha: { vida: { base: 10000000, atual: 5000000 } }, isMestre: false, souMestreReal: false, mesaId: 'M1', personaIAEscolhida: 'sexta',
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, sextaFeiraMemoria: {}, personagens: {},
        loreCapitulosPresente: [], loreCapitulosFuturo: [], mapaSexta: null, acoesSextaMapa: null, resumoTurnoMapa: null, cenario: null,
    });
});
afterEach(() => {
    cleanup(); reiniciarChamadaParaTeste?.(); vi.restoreAllMocks();
    globalThis.__NOVIDADES__ = originais;
    delete window.SpeechRecognition; delete window.speechSynthesis; delete window.SpeechSynthesisUtterance;
});

describe('no chat', () => {
    it.each(['quais as últimas mudanças?', 'Sexta, quero que você cheque as novidades', 'detalha a mudança 1', 'detalha a mudança 99', 'o que meu amigo mudou?'])('IA ligada, "%s" não chama a IA', async (t) => {
        await montar();
        await perguntar(t);
        expect(chamarGemini).not.toHaveBeenCalled();
        expect(ultima().role).toBe('ai');
    });
    it('jogador: nem título, autor ou descrição na tela, no histórico ou no que fica salvo', async () => {
        const { container } = await montar();
        for (const t of ['quais as últimas mudanças?', 'detalha a mudança 1', 'o que meu amigo mudou?']) await perguntar(t);
        const tudo = container.textContent + JSON.stringify(ctx.historico) + JSON.stringify({ ...localStorage }) + JSON.stringify(dados.salvarChat.mock.calls);
        expect(tudo).not.toMatch(/SEGREDO|Kage|natsuackermann|Ricardo|DESCRICAO/);
        expect(ultima().texto).toContain('Mexeram em: Mapa');
    });
    it('Mestre: título com HTML e link de script aparece como texto', async () => {
        useStore.setState({ isMestre: true, souMestreReal: true });
        const { container } = await montar();
        await perguntar('quais as últimas mudanças?');
        const balao = container.querySelector('.sexta-msg-ai');
        expect(balao.querySelector('img')).toBeNull();
        expect(balao.querySelector('a[href^="javascript"]')).toBeNull();
        expect(balao.textContent).toContain('onerror=alert(1)');
    });
    it('só a última mensagem mostra botões', async () => {
        await montar();
        await perguntar('quais as últimas mudanças?');
        expect(grupos()).toHaveLength(1);
        await perguntar('ajuda com nada: quanto de vida eu tenho?');
        await perguntar('quanto de vida eu tenho?');
        expect(grupos()).toHaveLength(0);
        await perguntar('quais as últimas mudanças?');
        expect(grupos()).toHaveLength(1);
    });
});

describe('IA fora do ar', () => {
    it('mostra o botão, e tocar nele responde sem a IA', async () => {
        falha();
        await montar();
        await perguntar(VAGA);
        expect(ultima()).toMatchObject({ role: 'erro', tipo: 'sem-resposta' });
        expect(chamarGemini).toHaveBeenCalledTimes(1);
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Quais as últimas mudanças?' })); });
        expect(chamarGemini).toHaveBeenCalledTimes(1);
        expect(ultima()).toMatchObject({ role: 'ai', local: 'consulta' });
        expect(ultima().texto).toContain('Mexeram em: Mapa');
    });
    it('duas falhas seguidas: botões só na última', async () => {
        falha();
        await montar();
        await perguntar(VAGA);
        await perguntar(VAGA);
        expect(grupos()).toHaveLength(1);
        expect(screen.getAllByRole('button', { name: 'Quais as últimas mudanças?' })).toHaveLength(1);
    });
    it('sem nada parecido: sem botões, com exemplos', async () => {
        falha();
        await montar();
        await perguntar('xyzzy plugh?');
        expect(grupos()).toHaveLength(0);
        expect(ultima().opcoes).toBeUndefined();
        expect(ultima().texto).toContain('quais as últimas mudanças?');
    });
    it('pedido de criação: sem sugestões e não entra na lista de "não entendi"', async () => {
        falha();
        await montar();
        await perguntar('crie uma crônica sobre as mudanças do reino');
        if (ultima().role === 'erro') expect(ultima().opcoes).toBeUndefined();
        expect(localStorage.getItem('rpgSextaFeira_naoEntendi') || '').not.toContain('crônica');
    });
});

describe('sem chave e por voz', () => {
    it('sem chave no aparelho responde assim mesmo', async () => {
        useStore.setState({ sextaFeiraConfig: {} });
        await montar();
        await perguntar('quais as últimas mudanças?');
        expect(ultima()).toMatchObject({ role: 'ai', local: 'consulta' });
    });
    it.each([
        ['jogador', false, /O app recebeu/],
        ['Mestre', true, /mudanças\. A mais recente: SEGREDO do Kage no mapa\./],
    ])('microfone (%s): responde e fala sem a IA', async (_, isMestre, esperado) => {
        const falas = [];
        window.speechSynthesis = { speak: (u) => falas.push(u.text), cancel: vi.fn(), getVoices: () => [] };
        window.SpeechSynthesisUtterance = function (t) { this.text = t; };
        useStore.setState({ isMestre, souMestreReal: isMestre });
        await montar();
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Falar com a Sexta-Feira' })); });
        const rec = recos.at(-1);
        const r = [{ transcript: 'sexta quais as últimas mudanças' }]; r.isFinal = true;
        await act(async () => { rec.onresult({ resultIndex: 0, results: [r] }); });
        await act(async () => { rec.onend(); });
        await act(async () => {});
        expect(chamarGemini).not.toHaveBeenCalled();
        expect(ultima()).toMatchObject({ role: 'ai', local: 'consulta' });
        expect(falas.join(' ')).toMatch(esperado);
        if (!isMestre) expect(falas.join(' ')).not.toMatch(/SEGREDO|Kage/);
    });
});
