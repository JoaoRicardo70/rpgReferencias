import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, act, cleanup, fireEvent, within } from '@testing-library/react';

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
import { AIFormProvider, useAIForm } from './AIFormContext';
import useStore from '../../stores/useStore';
import * as dados from '../../services/sextaFeiraDados';
import { chamarGemini } from '../../services/sextaFeiraIA';
import { SYSTEM_PROMPT_BB, SYSTEM_PROMPT_SEXTA_FEIRA } from '../../core/sextaFeira';
import { chaveFirebaseDoInstante } from '../../core/sextaFeiraSessao';

let ctx;
const Espia = () => { ctx = useAIForm(); return null; };
const montar = async () => {
    let r;
    await act(async () => { r = render(<AIFormProvider><Espia /><AIChat /></AIFormProvider>); });
    return r;
};
const perguntar = async (texto) => {
    await act(async () => { ctx.setMensagem(texto); });
    await act(async () => { await ctx.enviarMensagem(); });
};
const grupo = () => screen.queryByRole('group', { name: 'Com qual IA falar' });
const botao = (nome) => within(grupo()).getByRole('button', { name: new RegExp(nome) });
const rotulos = (c) => [...c.querySelectorAll('.sexta-msg-ai .sexta-msg-rotulo')].map(e => e.textContent);
const nomeAvatar = (c) => c.querySelector('.sexta-avatar-nome').textContent;
const prompt = (n = -1) => chamarGemini.mock.calls.at(n)[0].systemInstruction;
const chaveLocal = 'rpgSextaFeira_chat_M1_Ana';

beforeEach(() => {
    localStorage.clear();
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    chamarGemini.mockReset();
    chamarGemini.mockResolvedValue('resposta');
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.carregarEventosFeedDesde.mockResolvedValue([]);
    dados.carregarTranscricoesDesde.mockResolvedValue([]);
    dados.gravarUltimoResumoEm.mockResolvedValue();
    useStore.setState({
        meuNome: 'Ana', minhaFicha: {}, isMestre: true, souMestreReal: true, modoJogador: false, mesaId: 'M1', registrosCompartilhados: false,
        personaIAEscolhida: 'sexta',
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, sextaFeiraMemoria: {},
        personagens: {}, resumoTurnoMapa: null, cenario: null,
        loreCapitulosPresente: [], loreCapitulosFuturo: [],
        loreCapituloAtivoId: null, loreArcoAtivoIdPresente: null, loreCapFuturoAtivoId: null, loreArcoAtivoIdFuturo: null,
    });
});
afterEach(() => cleanup());

describe('seletor de persona', () => {
    it('Mestre vê os dois botões, com o da Sexta ligado', async () => {
        const { container } = await montar();
        expect(within(grupo()).getAllByRole('button')).toHaveLength(2);
        expect(botao('Sexta-Feira').getAttribute('aria-pressed')).toBe('true');
        expect(botao('BB').getAttribute('aria-pressed')).toBe('false');
        expect(nomeAvatar(container)).toBe('SEXTA-FEIRA');
    });
    it('clicar na BB troca avatar, texto vazio, classe e persiste; voltar desfaz', async () => {
        const { container } = await montar();
        await act(async () => { fireEvent.click(botao('BB')); });
        expect(useStore.getState().personaIAEscolhida).toBe('bb');
        expect(localStorage.getItem('rpgPersonaIA')).toBe('bb');
        expect(nomeAvatar(container)).toBe('BB');
        expect(container.querySelector('.sexta-avatar').className).toContain('sexta-avatar-persona-bb');
        expect(container.querySelector('.sexta-chat-vazio').textContent).toContain('BB-chan');
        await act(async () => { fireEvent.click(botao('Sexta-Feira')); });
        expect(nomeAvatar(container)).toBe('SEXTA-FEIRA');
        expect(container.querySelector('.sexta-chat-vazio').textContent).toContain('A Sexta-Feira está online');
    });
    it('jogador não vê o seletor e fica com a Sexta mesmo com bb salvo', async () => {
        useStore.setState({ isMestre: false, souMestreReal: false, personaIAEscolhida: 'bb' });
        const { container } = await montar();
        expect(grupo()).toBeNull();
        expect(nomeAvatar(container)).toBe('SEXTA-FEIRA');
        await perguntar('o reino caiu');
        expect(prompt().startsWith(SYSTEM_PROMPT_SEXTA_FEIRA)).toBe(true);
        expect(ctx.historico.at(-1)).toMatchObject({ role: 'ai', persona: 'sexta' });
        expect(rotulos(container)).toEqual(['SEXTA-FEIRA']);
    });
    it('Mestre em Modo Jogador perde o seletor e a BB; ao voltar recupera', async () => {
        useStore.setState({ personaIAEscolhida: 'bb' });
        const { container } = await montar();
        expect(nomeAvatar(container)).toBe('BB');
        await act(async () => { useStore.getState().setModoJogador(true); });
        expect(grupo()).toBeNull();
        expect(nomeAvatar(container)).toBe('SEXTA-FEIRA');
        await perguntar('o reino caiu');
        expect(prompt().startsWith(SYSTEM_PROMPT_SEXTA_FEIRA)).toBe(true);
        await act(async () => { useStore.getState().setModoJogador(false); });
        expect(nomeAvatar(container)).toBe('BB');
        await perguntar('de novo');
        expect(prompt().startsWith(SYSTEM_PROMPT_BB)).toBe(true);
    });
});

describe('prompt, persona na mensagem e rótulo', () => {
    it('troca no meio da conversa usa o prompt novo e mantém o rótulo antigo', async () => {
        const { container } = await montar();
        await perguntar('um');
        expect(prompt().startsWith(SYSTEM_PROMPT_SEXTA_FEIRA)).toBe(true);
        await act(async () => { fireEvent.click(botao('BB')); });
        await perguntar('dois');
        expect(prompt().startsWith(SYSTEM_PROMPT_BB)).toBe(true);
        expect(ctx.historico.filter(m => m.role === 'ai').map(m => m.persona)).toEqual(['sexta', 'bb']);
        expect(ctx.historico.filter(m => m.role === 'user').every(m => !('persona' in m))).toBe(true);
        expect(rotulos(container)).toEqual(['SEXTA-FEIRA', 'BB']);
        await act(async () => { fireEvent.click(botao('Sexta-Feira')); });
        expect(rotulos(container)).toEqual(['SEXTA-FEIRA', 'BB']);
        await perguntar('três');
        expect(prompt().startsWith(SYSTEM_PROMPT_SEXTA_FEIRA)).toBe(true);
    });
    it('mensagens antigas sem persona (ou com persona desconhecida) são da Sexta, mesmo com a BB escolhida', async () => {
        useStore.setState({ personaIAEscolhida: 'bb' });
        localStorage.setItem(chaveLocal, JSON.stringify([
            { role: 'ai', texto: 'velha' }, { role: 'ai', tipo: 'resumo', texto: 'r velho' },
            { role: 'ai', texto: 'x', persona: 'zzz' }, { role: 'ai', tipo: 'resumo', texto: 'r bb', persona: 'bb' },
        ]));
        const { container } = await montar();
        expect(rotulos(container)).toEqual(['SEXTA-FEIRA', 'SEXTA-FEIRA · RESUMO DE SESSÃO', 'SEXTA-FEIRA', 'BB · RESUMO DE SESSÃO']);
    });
    it('a persona vai para a cópia local da conversa', async () => {
        useStore.setState({ personaIAEscolhida: 'bb' });
        await montar();
        await perguntar('o reino caiu');
        expect(JSON.parse(localStorage.getItem(chaveLocal)).at(-1).persona).toBe('bb');
    });
    it('enquanto carrega, mostra BB no balão e trava o seletor', async () => {
        useStore.setState({ personaIAEscolhida: 'bb' });
        let soltar;
        chamarGemini.mockImplementation(() => new Promise(r => { soltar = r; }));
        const { container } = await montar();
        await act(async () => { ctx.setMensagem('o reino caiu'); });
        let envio;
        await act(async () => { envio = ctx.enviarMensagem(); });
        expect(container.querySelector('.sexta-msg-escrevendo .sexta-msg-rotulo').textContent).toBe('BB');
        expect(botao('BB').disabled).toBe(true);
        expect(botao('Sexta-Feira').disabled).toBe(true);
        await act(async () => { soltar('pronto'); await envio; });
        expect(botao('BB').disabled).toBe(false);
    });
    it('resumo de sessão usa o prompt e a persona da BB', async () => {
        useStore.setState({ personaIAEscolhida: 'bb' });
        const chave = chaveFirebaseDoInstante(Date.now() - 1000).slice(0, 8) + 'aaaaaaaaaaaa';
        dados.carregarEventosFeedDesde.mockResolvedValue([{ chave, evento: { tipo: 'ataque', nome: 'Ana', dano: 5 } }]);
        chamarGemini.mockResolvedValue('Crônica');
        const { container } = await montar();
        await act(async () => { await ctx.resumirSessao('hoje'); });
        expect(prompt().startsWith(SYSTEM_PROMPT_BB)).toBe(true);
        expect(ctx.historico.at(-1)).toMatchObject({ role: 'ai', tipo: 'resumo', persona: 'bb' });
        expect(rotulos(container)).toEqual(['BB · RESUMO DE SESSÃO']);
    });
});
