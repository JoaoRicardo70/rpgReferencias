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
import { limparFeitos } from '../../services/comandosSexta';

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
    limparFeitos();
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
const estados = () => (useStore.getState().minhaFicha.condicoes || []).map(c => c.id);
afterEach(() => { vi.useRealTimers(); delete window.speechSynthesis; delete window.SpeechSynthesisUtterance; });

describe('confirmar, cancelar e mudar de assunto', () => {
    it('"sim, pode" faz; um segundo "sim" não repete', async () => {
        so();
        const r = await enviar('perdi 500 de vida');
        expect(ultima(r).texto).toContain('Confirma?');
        expect(vida()).toBe(5000000);
        await enviar('sim, pode', r);
        expect(vida()).toBe(4500000);
        await enviar('sim', r);
        expect(vida()).toBe(4500000);
    });
    it('"não" cancela e o "sim" seguinte não ressuscita', async () => {
        so();
        const r = await enviar('liga a Fênix Verde');
        await enviar('não', r);
        expect(ultima(r).texto).toMatch(/^Certo, não mexi em nada\./);
        await enviar('sim', r);
        expect(fenix()).toBe(false);
    });
    it('uma ordem nova substitui a que esperava o sim', async () => {
        so();
        const r = await enviar('perdi 500 de vida');
        await enviar('liga a Fênix Verde', r);
        await enviar('sim', r);
        expect(fenix()).toBe(true);
        expect(vida()).toBe(5000000);
    });
    it.each([[4 * 60000 + 59000, 4500000], [5 * 60000, 5000000]])('"sim" depois de %i ms', async (espera, esperado) => {
        so();
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2027-01-01T12:00:00Z'));
        const r = await enviar('perdi 500 de vida');
        vi.setSystemTime(Date.now() + espera);
        await enviar('sim', r);
        expect(vida()).toBe(esperado);
    });
    it('ordem impossível mostra o motivo e não pede confirmação', async () => {
        so();
        const r = await enviar('gasta 10% de mana');
        expect(ultima(r).texto).toContain('Mana');
        expect(ultima(r).comando).toBeUndefined();
        expect(ultima(r).opcoes).toBeUndefined();
    });
    it('desfazer sem nada feito avisa', async () => {
        so();
        const r = await enviar('desfaz');
        expect(ultima(r).texto).toBe('Não tenho nada meu para desfazer agora.');
    });
});

describe('preferência desligada', () => {
    const sem = () => preferir({ soLocal: true, confirmarAcoes: false });
    it('ordem clara é feita na hora, com botão de desfazer', async () => {
        sem();
        const r = await enviar('liga a Fênix Verde');
        expect(fenix()).toBe(true);
        expect(ultima(r).opcoes).toEqual(['↩️ Desfazer']);
        expect(ultima(r).comando).toBeUndefined();
    });
    it.each(['estou sangrando', 'tomei 500'])('frase ambígua "%s" ainda pergunta', async (frase) => {
        sem();
        const r = await enviar(frase);
        expect(ultima(r).opcoes).toEqual(['✅ Confirmar', 'Cancelar']);
        expect(estados()).toEqual([]);
        expect(vida()).toBe(5000000);
        await enviar('sim', r);
        expect(estados().length + (5000000 - vida() > 0 ? 1 : 0)).toBe(1);
    });
});

describe('sem chave de IA e por voz', () => {
    const instalarVoz = () => {
        const speak = vi.fn();
        window.speechSynthesis = { speak, cancel: vi.fn() };
        window.SpeechSynthesisUtterance = function (texto) { this.text = texto; };
        return speak;
    };
    it('sem chave, a ordem e o "sim" funcionam', async () => {
        useStore.setState({ sextaFeiraConfig: {} });
        const r = await enviar('liga a Fênix Verde');
        await enviar('sim', r);
        expect(fenix()).toBe(true);
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('por voz: ela lê a pergunta em voz alta e o "Sim." falado confirma', async () => {
        so();
        const speak = instalarVoz();
        const r = montar().result;
        await act(async () => { await r.current.enviarMensagem('Liga a fênix verde.', { porVoz: true }); });
        const fala = speak.mock.calls.map(c => c[0].text).join(' ');
        expect(fala).toContain('Fênix Verde');
        expect(fala).toContain('Confirma?');
        expect(fala).not.toContain('*');
        await act(async () => { await r.current.enviarMensagem('Sim.', { porVoz: true }); });
        expect(fenix()).toBe(true);
    });
});

describe('comandar_ficha pela IA', () => {
    const pedir = async (comandos) => {
        let volta = null;
        chamarGemini.mockImplementation(async ({ ferramentas }) => { volta = await ferramentas.executar('comandar_ficha', { comandos }); return 'ok'; });
        await enviar('pode cuidar disso para mim?');
        return volta;
    };
    it('pede confirmação mesmo com a preferência desligada', async () => {
        preferir({ confirmarAcoes: false });
        const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
        const volta = await pedir(['perdi 500 de vida']);
        expect(confirmar).toHaveBeenCalledTimes(1);
        expect(volta.erro).toContain('não confirmou');
        expect(vida()).toBe(5000000);
    });
    it('jogador não mexe em outro nem abre a caixa', async () => {
        const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
        const volta = await pedir(['tira 300 de vida do Bruno']);
        expect(confirmar).not.toHaveBeenCalled();
        expect(volta.erro).toContain('só o Mestre');
    });
    it('confirmado: devolve o que fez', async () => {
        vi.spyOn(window, 'confirm').mockReturnValue(true);
        const volta = await pedir(['perdi 500 de vida']);
        expect(volta.ok).toBe(true);
        expect(volta.feito).toHaveLength(1);
        expect(volta.feito[0]).not.toContain('*');
        expect(vida()).toBe(4500000);
    });
    it('a mesa mudou com a caixa aberta: nada muda', async () => {
        vi.spyOn(window, 'confirm').mockImplementation(() => { useStore.setState({ mesaId: 'OUTRA' }); return true; });
        const volta = await pedir(['perdi 500 de vida']);
        expect(volta.erro).toContain('mudou');
        expect(vida()).toBe(5000000);
    });
});
