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

const montar = () => renderHook(() => useAIForm(), { wrapper: ({ children }) => <AIFormProvider>{children}</AIFormProvider> });
const PREF = 'rpgSextaFeira_preferencias';
const preferir = (p) => localStorage.setItem(PREF, JSON.stringify(p));
const enviar = async (texto, result = montar().result) => {
    await act(async () => { await result.current.enviarMensagem(texto); });
    return result;
};
const ultima = (r) => r.current.historico[r.current.historico.length - 1];
beforeEach(() => {
    limparCacheReferencia();
    localStorage.clear();
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    chamarGemini.mockReset().mockResolvedValue('resposta da IA');
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    useStore.setState({
        meuNome: 'Ana', minhaFicha: { vida: { base: 10000000, atual: 5000000 }, poderes: [{ id: 1, nome: 'Fênix Verde', categoria: 'forma', ativa: false, efeitos: [] }] }, isMestre: false, mesaId: 'M1',
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, sextaFeiraMemoria: {}, personagens: { Bruno: {} },
        loreCapitulosPresente: [], loreCapitulosFuturo: [], mapaSexta: null, acoesSextaMapa: null,
    });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const so = () => preferir({ soLocal: true });
const andar = async (r, textos) => { for (const t of textos) await enviar(t, r); };


const fenix = () => useStore.getState().minhaFicha.poderes[0].ativa;
const vida = () => useStore.getState().minhaFicha.vida.atual;
describe('ordens no chat', () => {
    it('mostra, espera o sim, faz e desfaz; sem chamar a IA mesmo com ela ligada', async () => {
        const r = await enviar('liga a Fênix Verde');
        expect(ultima(r)).toMatchObject({ opcoes: ['✅ Confirmar', 'Cancelar'], comando: { ordens: [{ op: 'ligar' }] } });
        expect(fenix()).toBe(false);
        await enviar('✅ Confirmar', r);
        expect(fenix()).toBe(true);
        expect(ultima(r).opcoes).toEqual(['↩️ Desfazer']);
        await enviar('↩️ Desfazer', r);
        expect(fenix()).toBe(false);
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('cancelar e mudar de assunto não executam', async () => {
        so();
        const r = await enviar('tomei 500 de dano');
        await enviar('Cancelar', r);
        expect(ultima(r).texto).toContain('não mexi');
        await andar(r, ['tomei 500 de dano', 'quanto de vida eu tenho?', 'sim']);
        expect(vida()).toBe(5000000);
    });
    it('"não precisa confirmar" faz na hora; "volta a confirmar" religa', async () => {
        so();
        const r = await enviar('não precisa confirmar');
        expect(r.current.preferencias.confirmarAcoes).toBe(false);
        await enviar('perdi 500 de vida', r);
        expect(vida()).toBe(4500000);
        await enviar('volta a confirmar', r);
        expect(r.current.preferencias.confirmarAcoes).toBe(true);
    });
    it('tentar de novo não repete a ordem; trocar de mesa invalida a confirmação', async () => {
        const r = await enviar('perdi 500 de vida');
        await enviar('sim', r);
        expect(vida()).toBe(4500000);
        await act(async () => { await r.current.tentarDeNovo(); });
        expect(ultima(r).texto).toContain('já cumpri');
        expect(vida()).toBe(4500000);
        await enviar('perdi 500 de vida', r);
        act(() => { useStore.setState({ mesaId: 'OUTRA' }); });
        await enviar('sim', r);
        expect(vida()).toBe(4500000);
    });
    it('no meio de uma criação, a resposta é da criação', async () => {
        so();
        const r = await enviar('crie uma técnica de luz de cura chamada Sol');
        await enviar('cura 20%', r);
        expect(ultima(r).comando).toBeUndefined();
        expect(vida()).toBe(5000000);
    });
    it('sem "Dados da mesa" não mexe', async () => {
        preferir({ soLocal: true, mesa: false });
        const r = await enviar('liga a Fênix Verde');
        expect(ultima(r).comando).toBeUndefined();
    });
    it('a IA pede pela ferramenta: sem a confirmação da pessoa nada muda', async () => {
        let volta = null;
        chamarGemini.mockImplementation(async ({ ferramentas }) => { volta = await ferramentas.executar('comandar_ficha', { comandos: ['liga Fênix Verde', 'voa'] }); return 'ok'; });
        const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
        await enviar('pode acender a minha fênix aí?');
        expect(volta).toMatchObject({ erro: expect.stringContaining('não confirmou') });
        expect(fenix()).toBe(false);
        confirmar.mockReturnValue(true);
        cleanup();
        await enviar('pode acender a minha fênix aí?');
        expect(volta).toMatchObject({ ok: true, naoFeito: [expect.stringContaining('voa')] });
        expect(fenix()).toBe(true);
    });
    it('avisos: liga, desliga e fala por texto; o botão de um aviso manda o pedido pela conversa, uma vez', async () => {
        so();
        const r = await enviar('só avisa o importante');
        expect(JSON.parse(localStorage.getItem('rpg_config')).avisosSexta).toBe('essencial');
        await enviar('fala os avisos', r);
        expect(localStorage.getItem('rpgAvisosSexta_voz')).toBe('1');
        await act(async () => { useStore.setState({ abaAtiva: 'aba-oraculo' }); useStore.getState().pedirParaSexta('Liga Fênix Verde'); });
        expect(useStore.getState().sextaPedido).toBeNull();
        expect(ultima(r)).toMatchObject({ comando: { ordens: [{ op: 'ligar' }] } });
        expect(fenix()).toBe(false);
    });
    it('personalidade nas ordens: comenta às vezes, desfaz e desiste com fala própria', async () => {
        so();
        const sorte = vi.spyOn(Math, 'random').mockReturnValue(0);
        const r = await enviar('tomei 500 de dano');
        await enviar('sim', r);
        expect(ultima(r).texto).toMatch(/Doeu\? Imagino\./);
        await enviar('desfazer', r);
        expect(ultima(r).texto).toMatch(/não da minha memória/);
        await andar(r, ['perdi 10 de vida', 'não']);
        expect(ultima(r).texto).toMatch(/não mexi em nada\. Indecisão/);
        sorte.mockReturnValue(0.9);
        await andar(r, ['tomei 500 de dano', 'sim']);
        expect(ultima(r).texto).not.toMatch(/\n\n/);
        sorte.mockRestore();
    });
});
