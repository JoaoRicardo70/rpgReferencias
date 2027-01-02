import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn(), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/ditadoGemini', () => ({ podeGravarFala: vi.fn(), gravarAteCalar: vi.fn(), transcreverFala: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn(), listarModelosGemini: vi.fn() }));
vi.mock('../../services/sextaFeiraDados', () => ({
    LIMITE_MENSAGENS_CHAT_SALVAS: 60,
    carregarChat: vi.fn(), salvarChat: vi.fn(),
    carregarEventosFeedDesde: vi.fn(), carregarTranscricoesDesde: vi.fn(),
    memorizarFato: vi.fn(), apagarFato: vi.fn(),
    lerUltimoResumoEm: vi.fn(), gravarUltimoResumoEm: vi.fn(),
}));

import { AIChat } from './AISubComponents';
import { AIFormProvider } from './AIFormContext';
import useStore from '../../stores/useStore';
import * as dados from '../../services/sextaFeiraDados';
import { chamarGemini } from '../../services/sextaFeiraIA';
import { podeGravarFala, gravarAteCalar, transcreverFala } from '../../services/ditadoGemini';
import { reiniciarChamadaParaTeste } from '../../services/chamadaSexta';

const campo = () => screen.getByLabelText('Mensagem para a Sexta-Feira');
const montar = () => render(<AIFormProvider><AIChat /></AIFormProvider>);
const botaoMic = () => screen.queryByRole('button', { name: /Falar com a Sexta-Feira|Parar de ouvir|Transcrevendo/ });
const clicarMic = () => act(() => { fireEvent.click(botaoMic()); });
const flush = () => act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
const textoEnviado = () => chamarGemini.mock.calls[0][0].contents.at(-1).parts[0].text;

let instancias; let gravacoes;
class FakeReco {
    constructor() { this.start = vi.fn(); this.stop = vi.fn(); this.abort = vi.fn(); instancias.push(this); }
}
// Gravacao controlavel: resolver({amostras, motivo}) ou rejeitar(err).
const novaGravacao = () => {
    const g = { parar: vi.fn() };
    g.resultado = new Promise((res, rej) => { g.resolver = res; g.rejeitar = rej; });
    g.resultado.catch(() => {});
    gravacoes.push(g);
    return g;
};
const AMOSTRAS = new Float32Array(16000).fill(0.1);
const usarUA = (ua) => vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua);

beforeEach(() => {
    instancias = []; gravacoes = [];
    sessionStorage.clear(); localStorage.clear();
    delete window.SpeechRecognition; delete window.webkitSpeechRecognition;
    window.SpeechRecognition = FakeReco;
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    chamarGemini.mockReset();
    podeGravarFala.mockReset().mockReturnValue(true);
    gravarAteCalar.mockReset().mockImplementation(novaGravacao);
    transcreverFala.mockReset();
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.carregarEventosFeedDesde.mockResolvedValue([]);
    dados.carregarTranscricoesDesde.mockResolvedValue([]);
    vi.spyOn(window, 'alert').mockImplementation(() => {});
    useStore.setState({
        meuNome: 'Ana', minhaFicha: {}, isMestre: false, mesaId: 'M1', registrosCompartilhados: false,
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'mod' }, sextaFeiraMemoria: {},
        personagens: {}, resumoTurnoMapa: null, cenario: null,
        loreCapitulosPresente: [], loreCapitulosFuturo: [],
        loreCapituloAtivoId: null, loreArcoAtivoIdPresente: null, loreCapFuturoAtivoId: null, loreArcoAtivoIdFuturo: null,
    });
});
afterEach(() => {
    // 📞 A chamada é do módulo (services/chamadaSexta.js): zera entre um teste e outro.
    act(() => { reiniciarChamadaParaTeste(); });
    cleanup(); vi.restoreAllMocks();
    delete window.SpeechRecognition; delete window.webkitSpeechRecognition;
    sessionStorage.clear();
});

describe('BotaoMicrofone - modo gemini (app desktop)', () => {
    it('UA Electron usa a gravacao, nao o SpeechRecognition', async () => {
        usarUA('Mozilla/5.0 Electron/30.0.0 Safari/537');
        montar(); clicarMic();
        expect(gravarAteCalar).toHaveBeenCalledTimes(1);
        expect(instancias).toHaveLength(0);
        expect(botaoMic().className).toContain('ouvindo');
    });
    it('entrega o texto transcrito via enviarMensagem (porVoz) e limpa o campo', async () => {
        usarUA('Mozilla/5.0 Electron/30.0.0');
        chamarGemini.mockResolvedValue('resposta');
        transcreverFala.mockResolvedValue('quem é o Natsu');
        montar(); clicarMic();
        gravacoes[0].resolver({ amostras: AMOSTRAS, motivo: 'silencio' });
        await flush();
        expect(transcreverFala).toHaveBeenCalledTimes(1);
        const arg = transcreverFala.mock.calls[0][0];
        expect(arg.chave).toBe('K'); expect(arg.modelo).toBe('mod'); expect(arg.amostras).toBe(AMOSTRAS);
        expect(arg.sinal).toBeTruthy();
        expect(chamarGemini).toHaveBeenCalledTimes(1);
        expect(textoEnviado()).toContain('quem é o Natsu');
        expect(campo().value).toBe('');
        expect(screen.getByText('quem é o Natsu')).toBeTruthy();
        expect(botaoMic().className).not.toContain('ouvindo');
    });
    it('clicar enquanto grava chama parar() da gravacao', () => {
        usarUA('Electron/30');
        montar(); clicarMic(); clicarMic();
        expect(gravacoes[0].parar).toHaveBeenCalledTimes(1);
        expect(gravarAteCalar).toHaveBeenCalledTimes(1);
    });
    it('sem-fala: avisa "Não ouvi nada" e nao transcreve', async () => {
        usarUA('Electron/30');
        montar(); clicarMic();
        gravacoes[0].resolver({ amostras: new Float32Array(0), motivo: 'sem-fala' });
        await flush();
        expect(transcreverFala).not.toHaveBeenCalled();
        expect(window.alert).toHaveBeenCalledWith(expect.stringMatching(/Não ouvi nada/));
    });
    it('transcricao vazia: avisa "Não ouvi nada" e nao envia', async () => {
        usarUA('Electron/30');
        transcreverFala.mockResolvedValue('');
        montar(); clicarMic();
        gravacoes[0].resolver({ amostras: AMOSTRAS, motivo: 'silencio' });
        await flush();
        expect(window.alert).toHaveBeenCalledWith(expect.stringMatching(/Não ouvi nada/));
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('erro do Gemini na transcricao: mostra a mensagem e volta ao normal', async () => {
        usarUA('Electron/30');
        transcreverFala.mockRejectedValue(new Error('Cota do Gemini esgotada'));
        montar(); clicarMic();
        gravacoes[0].resolver({ amostras: AMOSTRAS, motivo: 'silencio' });
        await flush();
        expect(window.alert).toHaveBeenCalledWith('Cota do Gemini esgotada');
        expect(botaoMic().className).not.toContain('ouvindo');
        expect(botaoMic().disabled).toBe(false);
    });
    it('microfone negado (NotAllowedError) mostra aviso de bloqueio', async () => {
        usarUA('Electron/30');
        montar(); clicarMic();
        gravacoes[0].rejeitar(Object.assign(new Error('x'), { name: 'NotAllowedError' }));
        await flush();
        expect(window.alert).toHaveBeenCalledWith(expect.stringMatching(/bloqueou o microfone/));
        expect(botaoMic().className).not.toContain('ouvindo');
    });
    it('com anexo, texto vai ao campo e nao envia', async () => {
        usarUA('Electron/30');
        transcreverFala.mockResolvedValue('o arquivo');
        montar();
        const input = document.querySelector('input[type="file"]');
        await act(async () => { fireEvent.change(input, { target: { files: [new File(['c'], 'a.txt', { type: 'text/plain' })] } }); });
        await flush();
        act(() => { fireEvent.change(campo(), { target: { value: 'sobre' } }); });
        clicarMic();
        gravacoes[0].resolver({ amostras: AMOSTRAS, motivo: 'silencio' });
        await flush();
        expect(chamarGemini).not.toHaveBeenCalled();
        expect(campo().value).toBe('sobre o arquivo');
    });
    it('desktop sem chave da IA nao usa gemini: cai no navegador', () => {
        usarUA('Electron/30');
        useStore.setState({ sextaFeiraConfig: null });
        montar(); clicarMic();
        expect(gravarAteCalar).not.toHaveBeenCalled();
        expect(instancias).toHaveLength(1);
    });
    it('sem SpeechRecognition mas com gravacao e chave: botao existe e usa gemini', () => {
        delete window.SpeechRecognition;
        montar(); expect(botaoMic()).not.toBeNull();
        clicarMic();
        expect(gravarAteCalar).toHaveBeenCalledTimes(1);
    });
    it('sem SpeechRecognition e sem gravacao: sem botao', () => {
        delete window.SpeechRecognition; podeGravarFala.mockReturnValue(false);
        montar();
        expect(botaoMic()).toBeNull();
    });
});

describe('BotaoMicrofone - erro network troca para gemini', () => {
    it('network: avisa nada, lembra na sessao e comeca a gravar na hora', async () => {
        montar(); clicarMic();
        const r = instancias[0];
        act(() => r.onerror({ error: 'network' }));
        act(() => r.onend());
        expect(window.alert).not.toHaveBeenCalled();
        expect(sessionStorage.getItem('rpgDitadoGemini')).toBe('1');
        expect(gravarAteCalar).toHaveBeenCalledTimes(1);
        expect(botaoMic().className).toContain('ouvindo');
        // proxima vez ja vai direto pro gemini
        gravacoes[0].resolver({ amostras: new Float32Array(0), motivo: 'sem-fala' });
        await flush();
        clicarMic();
        expect(gravarAteCalar).toHaveBeenCalledTimes(2);
        expect(instancias).toHaveLength(1);
    });
    it('network sem chave da IA: mostra o aviso do navegador, sem gravar', () => {
        useStore.setState({ sextaFeiraConfig: null });
        montar(); clicarMic();
        const r = instancias[0];
        act(() => r.onerror({ error: 'network' }));
        act(() => r.onend());
        expect(gravarAteCalar).not.toHaveBeenCalled();
        expect(window.alert).toHaveBeenCalledWith(expect.stringMatching(/Gemini/));
    });
    it('falha lembrada na sessao: ja monta em modo gemini', () => {
        sessionStorage.setItem('rpgDitadoGemini', '1');
        montar(); clicarMic();
        expect(gravarAteCalar).toHaveBeenCalledTimes(1);
        expect(instancias).toHaveLength(0);
    });
});

describe('BotaoMicrofone - unmount no modo gemini', () => {
    it('desmontar gravando: para a gravacao e nao transcreve nem avisa', async () => {
        usarUA('Electron/30');
        const { unmount } = montar(); clicarMic();
        unmount();
        expect(gravacoes[0].parar).toHaveBeenCalledTimes(1);
        gravacoes[0].resolver({ amostras: AMOSTRAS, motivo: 'clique' });
        await flush();
        expect(transcreverFala).not.toHaveBeenCalled();
        expect(window.alert).not.toHaveBeenCalled();
    });
    it('desmontar gravando e o microfone rejeitar: sem aviso', async () => {
        usarUA('Electron/30');
        const { unmount } = montar(); clicarMic();
        unmount();
        gravacoes[0].rejeitar(Object.assign(new Error('x'), { name: 'NotFoundError' }));
        await flush();
        expect(window.alert).not.toHaveBeenCalled();
    });
    it('desmontar durante a transcricao: aborta o sinal, sem setState/aviso/envio', async () => {
        usarUA('Electron/30');
        let liberar; let sinal;
        transcreverFala.mockImplementation(({ sinal: s }) => { sinal = s; return new Promise((res) => { liberar = res; }); });
        const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
        const { unmount } = montar(); clicarMic();
        gravacoes[0].resolver({ amostras: AMOSTRAS, motivo: 'silencio' });
        await flush();
        unmount();
        expect(sinal.aborted).toBe(true);
        liberar('texto tardio');
        await flush();
        expect(chamarGemini).not.toHaveBeenCalled();
        expect(window.alert).not.toHaveBeenCalled();
        expect(erro).not.toHaveBeenCalled();
    });
    it('desmontar durante a transcricao que falha por abort: nao avisa', async () => {
        usarUA('Electron/30');
        let rejeitar;
        transcreverFala.mockImplementation(() => new Promise((_, rej) => { rejeitar = rej; }));
        const { unmount } = montar(); clicarMic();
        gravacoes[0].resolver({ amostras: AMOSTRAS, motivo: 'silencio' });
        await flush();
        unmount();
        rejeitar(new Error('abortado'));
        await flush();
        expect(window.alert).not.toHaveBeenCalled();
    });
});

describe('BotaoMicrofone - StrictMode', () => {
    it('continua funcionando apos montar/desmontar/montar do StrictMode', async () => {
        usarUA('Electron/30');
        chamarGemini.mockResolvedValue('r');
        transcreverFala.mockResolvedValue('o reino, Sexta');
        render(<React.StrictMode><AIFormProvider><AIChat /></AIFormProvider></React.StrictMode>);
        clicarMic();
        gravacoes[0].resolver({ amostras: AMOSTRAS, motivo: 'silencio' });
        await flush();
        expect(chamarGemini).toHaveBeenCalledTimes(1);
        expect(textoEnviado()).toContain('o reino, Sexta');
    });
});
