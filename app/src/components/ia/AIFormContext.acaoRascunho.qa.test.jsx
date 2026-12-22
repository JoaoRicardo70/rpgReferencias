import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, renderHook, act, cleanup } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn(), listarModelosGemini: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));
vi.mock('../../services/sextaFeiraDados', () => ({
    LIMITE_MENSAGENS_CHAT_SALVAS: 60,
    carregarChat: vi.fn(), salvarChat: vi.fn(),
    carregarEventosFeedDesde: vi.fn(), carregarTranscricoesDesde: vi.fn(),
    memorizarFato: vi.fn(), apagarFato: vi.fn(), lerUltimoResumoEm: vi.fn(), gravarUltimoResumoEm: vi.fn(),
    anexarNaFicha: vi.fn(), enviarPendente: vi.fn(), registrarDecisao: vi.fn(), reivindicarPendente: vi.fn(),
}));
const dialogos = vi.hoisted(() => ({ avisar: vi.fn(), confirmar: vi.fn(), pedirTexto: vi.fn(), pedirTextos: vi.fn() }));
vi.mock('./DialogosSexta', () => ({ useDialogosSexta: () => dialogos, ModalSexta: () => null }));

import { AIFormProvider, useAIForm, MAX_CHARS_ANEXO } from './AIFormContext';
import { AIChat } from './AIChat';
import useStore from '../../stores/useStore';
import { chamarGemini } from '../../services/sextaFeiraIA';
import { salvarFichaSilencioso } from '../../services/firebase-sync';
import * as dados from '../../services/sextaFeiraDados';
import { VALIDADE_ACAO_RASCUNHO_MS as VALIDADE } from '../../core/rascunhoSexta';

const ficha = () => ({
    bio: {}, vida: { base: 5000000, atual: 5000000 }, mana: { base: 50000000, atual: 50000000 }, aura: { base: 50000000, atual: 50000000 },
    chakra: { base: 50000000, atual: 50000000 }, corpo: { base: 50000000, atual: 50000000 }, forca: { base: 1000000 },
    poderes: [], inventario: [], passivas: [], seresSelados: [], ataquesElementais: [], combate: {}, supressaoPoder: 100,
});
const HAB = ['propor_habilidade', { nome: 'Golpe Solar', categoria: 'habilidade', dadosQtd: 2, dadosFaces: 6, custoPercentual: 10 }];
const wrapper = ({ children }) => <AIFormProvider>{children}</AIFormProvider>;
const montar = () => renderHook(() => useAIForm(), { wrapper });
const acao = () => useStore.getState().acaoRascunhoSexta;
const pedirAcao = (id, qual, extra = {}) => act(async () => { useStore.getState().setAcaoRascunhoSexta({ id, acao: qual, em: Date.now(), ...extra }); });

// Resposta controlada: a ferramenta roda na hora, o texto só chega quando `soltar()` for chamado.
function geminiPendente(chamadas = [HAB]) {
    let soltar, falhar;
    const espera = new Promise((res, rej) => { soltar = () => res('Preparei.'); falhar = () => rej(new Error('caiu')); });
    chamarGemini.mockImplementation(async ({ ferramentas, aoProgresso }) => {
        aoProgresso?.({ tipo: 'rodada', rodada: 0, max: 8 });
        for (const [nome, args] of chamadas) { aoProgresso?.({ tipo: 'ferramenta', nome }); await ferramentas.executar(nome, args); }
        return espera;
    });
    return { soltar: () => soltar(), falhar: () => falhar() };
}
async function iniciar(r) {
    act(() => r.current.setMensagem('crie'));
    let p;
    await act(async () => { p = r.current.enviarMensagem(); });
    return { p };
}
async function pedir(r, chamadas = [HAB]) {
    const g = geminiPendente(chamadas);
    act(() => r.current.setMensagem('crie'));
    let p;
    await act(async () => { p = r.current.enviarMensagem(); });
    await act(async () => { g.soltar(); await p; });
    const idx = r.current.historico.length - 1;
    return { idx, proposta: r.current.historico[idx].propostas[0] };
}
const estadoDe = (r, i) => r.current.historico[i].propostas[0].estado;

beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    [chamarGemini, dados.anexarNaFicha, dados.enviarPendente].forEach(m => m.mockReset());
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.carregarEventosFeedDesde.mockResolvedValue([]);
    dados.carregarTranscricoesDesde.mockResolvedValue([]);
    dados.enviarPendente.mockResolvedValue({});
    dialogos.confirmar.mockResolvedValue(true);
    window.matchMedia = undefined;
    useStore.setState({
        meuNome: 'Mestre', minhaFicha: ficha(), isMestre: true, mesaId: 'M1', rascunhoSexta: null, rascunhosSexta: [], acaoRascunhoSexta: null,
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, registrosCompartilhados: false, sextaFeiraPendentes: {}, sextaFeiraDecisoes: {},
        sextaFeiraMemoria: {}, personagens: {}, resumoTurnoMapa: null, cenario: null,
        loreCapitulosPresente: [{ id: 1, titulo: 'C', tierList: [], arcos: [{ id: 11, titulo: 'A', texto: 't' }] }], loreCapitulosFuturo: [],
        loreCapituloAtivoId: 1, loreArcoAtivoIdPresente: 11, loreCapFuturoAtivoId: null, loreArcoAtivoIdFuturo: null,
    });
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('store.acaoRascunhoSexta consumida pelo AIFormContext', () => {
    it('Mestre: aprovar monta na ficha, limpa a ação e o rascunho', async () => {
        const { result } = montar();
        const { idx, proposta } = await pedir(result);
        expect(useStore.getState().rascunhoSexta?.id).toBe(proposta.id);
        await pedirAcao(proposta.id, 'aprovar');
        expect(useStore.getState().minhaFicha.poderes).toHaveLength(1);
        expect(useStore.getState().minhaFicha.poderes[0].pasta).toBe('Neutro');
        expect(estadoDe(result, idx)).toBe('aplicada');
        expect(acao()).toBeNull();
        expect(useStore.getState().rascunhoSexta).toBeNull();
    });
    it('descartar marca o cartão e não grava', async () => {
        const { result } = montar();
        const { idx, proposta } = await pedir(result);
        await pedirAcao(proposta.id, 'descartar');
        expect(estadoDe(result, idx)).toBe('descartada');
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(acao()).toBeNull();
    });
    it('jogador: aprovar envia ao Mestre uma única vez', async () => {
        useStore.setState({ isMestre: false, meuNome: 'Ana' });
        const { result } = montar();
        const { idx, proposta } = await pedir(result);
        await pedirAcao(proposta.id, 'aprovar');
        expect(dados.enviarPendente).toHaveBeenCalledTimes(1);
        expect(estadoDe(result, idx)).toBe('enviada');
        expect(useStore.getState().minhaFicha.poderes).toHaveLength(0);
    });
    it('cartão inexistente sem resposta carregando: esquece', async () => {
        montar();
        await pedirAcao('nada', 'aprovar');
        expect(acao()).toBeNull();
    });
    it('cartão já resolvido: só limpa', async () => {
        const { result } = montar();
        const { idx, proposta } = await pedir(result);
        act(() => { result.current.descartarProposta(idx, proposta.id); });
        await pedirAcao(proposta.id, 'aprovar');
        expect(acao()).toBeNull();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('pedido velho (sem aguardando) é esquecido sem gravar', async () => {
        const { result } = montar();
        const { proposta } = await pedir(result);
        await pedirAcao(proposta.id, 'aprovar', { em: Date.now() - VALIDADE - 1 });
        expect(acao()).toBeNull();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('resposta chega DEPOIS da validade: a ação aguardando ainda roda', async () => {
        vi.useFakeTimers();
        const g = geminiPendente();
        const { result } = montar();
        const { p } = await iniciar(result);
        const id = useStore.getState().rascunhoSexta.id;
        await pedirAcao(id, 'aprovar');
        expect(acao()).toMatchObject({ aguardando: true });
        await act(async () => { await vi.advanceTimersByTimeAsync(VALIDADE * 3); });
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        await act(async () => { g.soltar(); await p; });
        expect(useStore.getState().minhaFicha.poderes).toHaveLength(1);
        expect(acao()).toBeNull();
    });
    it('resposta falha enquanto aguarda: ação esquecida', async () => {
        const g = geminiPendente();
        const { result } = montar();
        const { p } = await iniciar(result);
        await pedirAcao(useStore.getState().rascunhoSexta.id, 'aprovar');
        await act(async () => { g.falhar(); await p; });
        expect(acao()).toBeNull();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('conversa desmontada: o pedido aguardando vai junto', async () => {
        geminiPendente();
        const r = montar();
        await iniciar(r.result);
        await pedirAcao(useStore.getState().rascunhoSexta.id, 'aprovar');
        r.unmount();
        expect(acao()).toBeNull();
    });
    it.each([['descartar', 0, 'descartada'], [null, 1, 'aplicada']])('Protocolo total com pedido %s durante a resposta', async (qual, gravados, estado) => {
        const g = geminiPendente();
        const { result } = montar();
        act(() => { result.current.alternarPreferencia('protocoloTotal'); });
        const { p } = await iniciar(result);
        if (qual) await pedirAcao(useStore.getState().rascunhoSexta.id, qual);
        await act(async () => { g.soltar(); await p; });
        expect(useStore.getState().minhaFicha.poderes).toHaveLength(gravados);
        expect(estadoDe(result, result.current.historico.length - 1)).toBe(estado);
        expect(acao()).toBeNull();
    });
});

describe('proteções de descartar/enviar', () => {
    it('descartar recusa enquanto aplica', async () => {
        useStore.setState({ personagens: { Ana: ficha() } });
        let liberar;
        dados.anexarNaFicha.mockImplementation(() => new Promise(res => { liberar = res; }));
        const { result } = montar();
        const { idx, proposta } = await pedir(result, [['propor_habilidade', { ...HAB[1], alvo: 'Ana' }]]);
        let p, ok;
        await act(async () => { p = result.current.aplicarProposta(idx, proposta.id); });
        act(() => { ok = result.current.descartarProposta(idx, proposta.id); });
        expect(ok).toBe(false);
        expect(estadoDe(result, idx)).toBe('nova');
        expect(dialogos.avisar).toHaveBeenCalledWith(expect.stringMatching(/já está sendo/), 'erro');
        await act(async () => { liberar(); await p; });
        expect(estadoDe(result, idx)).toBe('aplicada');
    });
    it('envio duplo em paralelo manda uma vez; descartar recusa durante o envio', async () => {
        useStore.setState({ isMestre: false, meuNome: 'Ana' });
        let liberar;
        dados.enviarPendente.mockImplementation(() => new Promise(res => { liberar = res; }));
        const { result } = montar();
        const { idx, proposta } = await pedir(result);
        let a, b, d;
        await act(async () => { a = result.current.enviarPropostaParaAprovacao(idx, proposta.id); b = result.current.enviarPropostaParaAprovacao(idx, proposta.id); });
        act(() => { d = result.current.descartarProposta(idx, proposta.id); });
        expect(d).toBe(false);
        await act(async () => { liberar({}); await Promise.all([a, b]); });
        expect(await b).toBe(false);
        expect(dados.enviarPendente).toHaveBeenCalledTimes(1);
        expect(estadoDe(result, idx)).toBe('enviada');
    });
});

describe('anexo e partes escolhidas', () => {
    const anexar = (r, conteudo) => {
        const f = new File(['x'], 'ficha.txt', { type: 'text/plain' });
        f.text = async () => conteudo;
        return act(async () => { await r.current.handleArquivoSelecionado({ target: { files: [f], value: 'x' } }); });
    };
    it('anexo grande: envia cortado mas guarda o inteiro; seleção é cortada no limite', async () => {
        const { result } = montar();
        const inteiro = 'y'.repeat(MAX_CHARS_ANEXO + 500);
        await anexar(result, inteiro);
        expect(result.current.anexoCompleto).toEqual({ nome: 'ficha.txt', texto: inteiro });
        expect(result.current.arquivoTexto).toBe(`${'y'.repeat(MAX_CHARS_ANEXO)}\n...[TEXTO TRUNCADO]`);
        act(() => result.current.escolherPartesDoAnexo('só isto', { escolhidos: 1, total: 3 }));
        expect(result.current.arquivoTexto).toBe('só isto');
        expect(result.current.anexoCompleto.texto).toBe(inteiro);
        expect(result.current.anexoCompleto.escolha).toEqual({ escolhidos: 1, total: 3 });
        act(() => result.current.escolherPartesDoAnexo(inteiro, { escolhidos: 3, total: 3 }));
        expect(result.current.arquivoTexto.endsWith('[TEXTO TRUNCADO]')).toBe(true);
    });
});

describe('barra de progresso', () => {
    it('progressoSexta durante o envio e null depois (sucesso e falha)', async () => {
        for (const fim of ['soltar', 'falhar']) {
            const g = geminiPendente();
            const { result, unmount } = montar();
            expect(result.current.progressoSexta).toBeNull();
            const { p } = await iniciar(result);
            expect(result.current.progressoSexta).toMatchObject({ fase: 'conversa', criacoes: 1 });
            await act(async () => { g[fim](); await p; });
            expect(result.current.progressoSexta).toBeNull();
            unmount();
        }
    });
    it('AIChat mostra role=progressbar no balão de carregamento e some ao terminar', async () => {
        const g = geminiPendente();
        let ctx;
        const Probe = () => { ctx = useAIForm(); return null; };
        render(<AIFormProvider><AIChat /><Probe /></AIFormProvider>);
        expect(screen.queryByRole('progressbar')).toBeNull();
        act(() => ctx.setMensagem('crie'));
        let p;
        await act(async () => { p = ctx.enviarMensagem(); });
        const barra = screen.getByRole('progressbar');
        expect(barra.closest('.sexta-msg-escrevendo')).not.toBeNull();
        expect(Number(barra.getAttribute('aria-valuenow'))).toBeGreaterThanOrEqual(5);
        expect(barra.getAttribute('aria-valuetext')).toMatch(/1 criação/);
        await act(async () => { g.soltar(); await p; });
        expect(screen.queryByRole('progressbar')).toBeNull();
    });
});
