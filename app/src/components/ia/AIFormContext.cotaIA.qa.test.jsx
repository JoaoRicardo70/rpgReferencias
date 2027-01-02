import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderHook, act, cleanup } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn(), listarModelosGemini: vi.fn() }));
vi.mock('../../services/falaSexta', async (orig) => ({
    ...(await orig()),
    comecarFalaGradual: vi.fn(() => ({ acrescentar: vi.fn(), terminar: vi.fn() })),
    falar: vi.fn(),
}));
vi.mock('../../services/sextaFeiraDados', () => ({
    LIMITE_MENSAGENS_CHAT_SALVAS: 60,
    carregarChat: vi.fn(), salvarChat: vi.fn(),
    carregarEventosFeedDesde: vi.fn(), carregarTranscricoesDesde: vi.fn(),
    memorizarFato: vi.fn(), apagarFato: vi.fn(),
    lerUltimoResumoEm: vi.fn(), gravarUltimoResumoEm: vi.fn(),
    lerFichaReferencia: vi.fn(), guardarFichaReferencia: vi.fn(), apagarFichaReferencia: vi.fn(),
}));

import { AIFormProvider, useAIForm, limparCacheReferencia } from './AIFormContext';
import { marcarSemCota, cotaVoltaEm } from '../../services/cotaIA';
import { comecarFalaGradual } from '../../services/falaSexta';
import useStore from '../../stores/useStore';
import * as dados from '../../services/sextaFeiraDados';
import { chamarGemini } from '../../services/sextaFeiraIA';

const montar = () => renderHook(() => useAIForm(), { wrapper: ({ children }) => <AIFormProvider>{children}</AIFormProvider> });
const enviar = async (texto, result = montar().result, opcoes) => {
    await act(async () => { await result.current.enviarMensagem(texto, opcoes); });
    return result;
};
const ultima = (r) => r.current.historico[r.current.historico.length - 1];
const papeis = (r) => r.current.historico.map(m => m.tipo === 'recado' ? 'recado' : m.role);
const doUsuario = (r) => r.current.historico.filter(m => m.role === 'user').map(m => m.texto);
const enviado = (n = -1) => JSON.stringify(chamarGemini.mock.calls.at(n)[0].contents.at(-1));
const erro429 = (extra = {}) => Object.assign(new Error('A cota gratuita do Gemini neste modelo acabou.'), { status: 429, ...extra });
const ABERTA = 'o que você acha desse plano maluco?';
const OUTRA = 'me inventa uma história sobre o vilão';

beforeEach(() => {
    limparCacheReferencia();
    localStorage.clear();
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    chamarGemini.mockReset().mockResolvedValue('resposta da IA');
    comecarFalaGradual.mockClear();
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.carregarEventosFeedDesde.mockResolvedValue([]);
    dados.carregarTranscricoesDesde.mockResolvedValue([{ autor: 'Ana', texto: 'vamos atacar', timestamp: Date.now() }]);
    dados.gravarUltimoResumoEm.mockResolvedValue();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    useStore.setState({
        meuNome: 'Ana', minhaFicha: { vida: { base: 10000000, atual: 5000000 } }, isMestre: true, mesaId: 'M1',
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, sextaFeiraMemoria: {}, personagens: { Bruno: {} },
        loreCapitulosPresente: [], loreCapitulosFuturo: [], mapaSexta: null, acoesSextaMapa: null,
    });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('429 no chat', () => {
    it('sem horário: manda tocar no ↻ e não trava o próximo pedido', async () => {
        chamarGemini.mockRejectedValueOnce(erro429());
        const r = await enviar(ABERTA);
        expect(ultima(r)).toMatchObject({ role: 'erro', tipo: 'sem-resposta' });
        expect(ultima(r).texto).toContain('acabou no modelo que eu estava usando');
        expect(ultima(r).texto).toContain('↻');
        await enviar('tente novamente', r);
        expect(chamarGemini).toHaveBeenCalledTimes(2);
        expect(papeis(r)).toEqual(['user', 'ai']);
    });
    it('com horário: diz quando volta e não manda tocar em ↻', async () => {
        // Como no serviço de verdade: todos os modelos da chave acabaram, e a pausa fica gravada.
        chamarGemini.mockImplementationOnce(async () => { marcarSemCota(useStore.getState().sextaFeiraConfig.chaveGemini, Date.now() + 10 * 60000); throw erro429({ cotaVoltaEm: Date.now() + 10 * 60000 }); });
        const r = await enviar(ABERTA);
        expect(ultima(r).texto).toContain('Volta **em 10 min**');
        expect(ultima(r).texto).not.toContain('↻');
    });
    it.each([['marcar_no_mapa', { alvo: 'Bruno' }, true], ['estado_combate', {}, false], ['feed_recente', {}, false]])('ferramenta %s antes do 429: pede para conferir só se mexeu em algo', async (nome, args, mexeu) => {
        useStore.setState({ mapaSexta: { tokens: [{ nome: 'Bruno', x: 1, y: 1 }] }, acoesSextaMapa: { marcar: vi.fn(() => ({})) } });
        for (const textoParcial of ['', 'Bem, o plano']) {
            chamarGemini.mockImplementationOnce(async ({ ferramentas }) => { const x = await ferramentas.executar(nome, args); expect(x.erro).toBeUndefined(); throw erro429({ textoParcial }); });
            const r = await enviar(ABERTA);
            expect(/confira antes/.test(ultima(r).texto)).toBe(mexeu);
            cleanup();
        }
    });
    it('com parte da resposta na tela: guarda a parte e mostra o erro', async () => {
        chamarGemini.mockRejectedValueOnce(erro429({ textoParcial: 'Bem, o plano' }));
        const r = await enviar(ABERTA);
        expect(papeis(r)).toEqual(['user', 'ai', 'erro']);
        expect(r.current.historico[1].texto).toContain('Bem, o plano');
        await enviar('tenta de novo', r);
        expect(papeis(r)).toEqual(['user', 'ai']);
        expect(ultima(r).texto).toBe('resposta da IA');
    });
});

describe('durante a pausa', () => {
    it('pergunta local continua respondendo, sem pedir à IA', async () => {
        marcarSemCota('K', Date.now() + 600000);
        const r = await enviar('quanto de vida eu tenho?');
        expect(ultima(r)).toMatchObject({ role: 'ai', local: 'consulta' });
        expect(ultima(r).texto).toContain('Vida');
        await enviar('quem é o Bruno?', r);
        expect(ultima(r).role).toBe('ai');
        expect(ultima(r).texto).toMatch(/Bruno/);
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('"quando a cota volta?" e o uso respondem na hora, também sem chave', async () => {
        marcarSemCota('K', Date.now() + 600000);
        const r = await enviar('quando a cota volta?');
        expect(ultima(r).texto).toContain('Volta em 10 min');
        act(() => { useStore.setState({ sextaFeiraConfig: {} }); });
        await enviar('quanto de IA eu gastei hoje?', r);
        expect(ultima(r)).toMatchObject({ role: 'ai', local: 'acao' });
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('trocar de chave volta a pedir', async () => {
        marcarSemCota('K', Date.now() + 600000);
        const r = await enviar(ABERTA);
        expect(chamarGemini).not.toHaveBeenCalled();
        act(() => { useStore.setState({ sextaFeiraConfig: { chaveGemini: 'NOVA', modelo: 'm' } }); });
        await enviar('tente novamente', r);
        expect(chamarGemini).toHaveBeenCalledTimes(1);
        expect(ultima(r).texto).toBe('resposta da IA');
        expect(cotaVoltaEm('K')).toBeGreaterThan(0);
    });
    it('botão ↻ durante a pausa não pede e não duplica a conversa', async () => {
        marcarSemCota('K', Date.now() + 600000);
        const r = await enviar(ABERTA);
        await act(async () => { await r.current.tentarDeNovo(); });
        await act(async () => { await r.current.tentarDeNovo(); });
        expect(papeis(r)).toEqual(['user', 'erro']);
        expect(chamarGemini).not.toHaveBeenCalled();
    });
});

describe('resumo de sessão', () => {
    const resumir = async (r) => { await act(async () => { await r.current.resumirSessao('hoje'); }); };
    it('sem cota não pede; "tente novamente" depois refaz o resumo', async () => {
        marcarSemCota('K', Date.now() + 600000);
        const r = montar().result;
        await resumir(r);
        expect(chamarGemini).not.toHaveBeenCalled();
        expect(ultima(r).role).toBe('erro');
        expect(ultima(r).texto).toContain('Volta em 10 min');
        expect(r.current.carregando).toBe(false);
        localStorage.removeItem('rpgSextaCota');
        await enviar('tente novamente', r);
        expect(chamarGemini).toHaveBeenCalledTimes(1);
        expect(papeis(r)).toEqual(['user', 'ai']);
        expect(ultima(r)).toMatchObject({ tipo: 'resumo', texto: 'resposta da IA' });
        expect(dados.gravarUltimoResumoEm).toHaveBeenCalledTimes(1);
    });
});

describe('"tente novamente"', () => {
    it('depois de sucesso vira pergunta normal', async () => {
        const r = await enviar(ABERTA);
        await enviar('tente novamente', r);
        expect(doUsuario(r)).toEqual([ABERTA, 'tente novamente']);
        expect(chamarGemini).toHaveBeenCalledTimes(2);
    });
    it('↻ de um "de novo" que falhou depois de um sucesso não apaga a resposta que tinha dado certo', async () => {
        const r = await enviar(ABERTA);
        chamarGemini.mockRejectedValueOnce(erro429());
        await enviar('de novo', r);
        await act(async () => { await r.current.tentarDeNovo(); });
        expect(doUsuario(r)).toEqual([ABERTA, 'de novo']);
        expect(r.current.historico.filter(m => m.role === 'ai')).toHaveLength(2);
    });
    it('várias antigas no histórico: volta à pergunta de verdade e limpa tudo', async () => {
        const r = montar().result;
        await act(async () => {});
        act(() => {
            r.current.setHistorico([
                { role: 'user', texto: ABERTA }, { role: 'erro', texto: 'x' },
                { role: 'user', texto: 'tente novamente' }, { role: 'erro', texto: 'x' },
                { role: 'user', texto: 'tenta de novo kkk' }, { role: 'erro', texto: 'x' },
            ]);
        });
        await enviar('de novo', r);
        expect(papeis(r)).toEqual(['user', 'ai']);
        expect(doUsuario(r)).toEqual([ABERTA]);
        expect(enviado()).toContain(ABERTA);
        expect(enviado()).not.toContain('novamente');
    });
    it('com recado no meio e no fim: reconhece a falha e mantém os recados', async () => {
        const r = montar().result;
        await act(async () => {});
        act(() => {
            r.current.setHistorico([
                { role: 'user', texto: OUTRA }, { role: 'erro', texto: 'x' },
                { role: 'ai', tipo: 'recado', recadoId: '1', texto: 'recado um' },
                { role: 'user', texto: 'tente novamente' }, { role: 'erro', texto: 'x' },
                { role: 'ai', tipo: 'recado', recadoId: '2', texto: 'recado dois' },
            ]);
        });
        await enviar('tente novamente', r);
        expect(doUsuario(r)).toEqual([OUTRA]);
        expect(enviado()).toContain(OUTRA);
        expect(r.current.historico.filter(m => m.tipo === 'recado').map(m => m.recadoId)).toEqual(['1', '2']);
        expect(ultima(r).texto).toBe('resposta da IA');
    });
    it('com anexo na pergunta que falhou: o ↻ por texto reenvia o anexo', async () => {
        chamarGemini.mockRejectedValueOnce(erro429());
        const r = montar().result;
        act(() => { r.current.setArquivoTexto('SEGREDO DO ANEXO'); r.current.setNomeArquivo('a.txt'); r.current.setMensagem(OUTRA); });
        await act(async () => { await r.current.enviarMensagem(); });
        act(() => { r.current.setMensagem('tente novamente'); });
        await act(async () => { await r.current.enviarMensagem(); });
        expect(chamarGemini).toHaveBeenCalledTimes(2);
        expect(enviado()).toContain('SEGREDO DO ANEXO');
        expect(doUsuario(r)).toEqual([`${OUTRA}\n📄 [Arquivo: a.txt]`]);
        expect(r.current.mensagem).toBe('');
    });
    it('digitado junto com um anexo novo é uma mensagem nova (o anexo não se perde)', async () => {
        chamarGemini.mockRejectedValueOnce(erro429());
        const r = await enviar(OUTRA);
        act(() => { r.current.setArquivoTexto('ANEXO NOVO'); r.current.setNomeArquivo('b.txt'); r.current.setMensagem('tente novamente'); });
        await act(async () => { await r.current.enviarMensagem(); });
        expect(enviado()).toContain('ANEXO NOVO');
        expect(doUsuario(r)).toHaveLength(2);
    });
    it('por voz: refaz e fala a resposta', async () => {
        chamarGemini.mockRejectedValueOnce(erro429());
        const r = await enviar(OUTRA);
        expect(comecarFalaGradual).not.toHaveBeenCalled();
        let devolvido;
        await act(async () => { devolvido = await r.current.enviarMensagem('tenta de novo', { porVoz: true }); });
        expect(devolvido).toBe(true);
        expect(comecarFalaGradual).toHaveBeenCalledTimes(1);
        expect(doUsuario(r)).toEqual([OUTRA]);
    });
    it('por voz e falhando de novo: devolve false (a chamada desliga)', async () => {
        chamarGemini.mockRejectedValue(erro429());
        const r = await enviar(OUTRA);
        let devolvido;
        await act(async () => { devolvido = await r.current.enviarMensagem('de novo', { porVoz: true }); });
        expect(devolvido).toBe(false);
    });
});
