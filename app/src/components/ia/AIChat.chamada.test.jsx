import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn(), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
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
import { pararVoz } from '../../services/falaSexta';
import { reiniciarChamadaParaTeste } from '../../services/chamadaSexta';

const campo = () => screen.getByLabelText('Mensagem para a Sexta-Feira');
const montar = () => render(<AIFormProvider><AIChat /></AIFormProvider>);
const botaoMic = () => screen.queryByRole('button', { name: /^(Falar com a Sexta-Feira|Parar de ouvir|Interromper a Sexta-Feira)/ });
const botaoChamada = () => screen.getByRole('button', { name: /^(Modo conversa|Desligar a chamada)/ });

let instancias;
let falas; // utterances enviadas ao speak
class FakeReco {
    constructor() {
        this.start = vi.fn(); this.stop = vi.fn(); this.abort = vi.fn();
        instancias.push(this);
    }
}
const res = (texto, isFinal) => { const r = [{ transcript: texto }]; r.isFinal = isFinal; return r; };
const resultado = (rec, lista) => act(() => rec.onresult({ resultIndex: 0, results: lista }));
const fim = (rec) => act(() => rec.onend());
const ultimo = () => instancias.at(-1);
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const esperar = (ms) => act(async () => { await new Promise(r => setTimeout(r, ms)); });
const clicar = (el) => act(() => { fireEvent.click(el); });
const acabarFalas = () => act(() => { const ativas = [...falas]; ativas.forEach(u => u.onend()); });
// Fala algo no microfone atual (resultado final + fim do reconhecimento).
const dizer = async (texto) => { const r = ultimo(); resultado(r, [res(texto, true)]); fim(r); await flush(); };

beforeEach(() => {
    instancias = []; falas = [];
    window.SpeechRecognition = FakeReco;
    delete window.webkitSpeechRecognition;
    window.speechSynthesis = { speak: vi.fn((u) => { falas.push(u); }), cancel: vi.fn(), getVoices: () => [] };
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
    localStorage.clear();
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    chamarGemini.mockReset();
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.carregarEventosFeedDesde.mockResolvedValue([]);
    dados.carregarTranscricoesDesde.mockResolvedValue([]);
    vi.spyOn(window, 'alert').mockImplementation(() => {});
    useStore.setState({
        meuNome: 'Ana', minhaFicha: {}, isMestre: false, mesaId: 'M1', registrosCompartilhados: false,
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, sextaFeiraMemoria: {},
        personagens: {}, resumoTurnoMapa: null, cenario: null,
        loreCapitulosPresente: [], loreCapitulosFuturo: [],
        loreCapituloAtivoId: null, loreArcoAtivoIdPresente: null, loreCapFuturoAtivoId: null, loreArcoAtivoIdFuturo: null,
    });
});
afterEach(() => {
    // 📞 A chamada é do módulo (services/chamadaSexta.js): zera entre um teste e outro.
    act(() => { reiniciarChamadaParaTeste(); });
    act(() => { pararVoz(); });
    cleanup(); vi.restoreAllMocks();
    delete window.SpeechRecognition; delete window.webkitSpeechRecognition;
    delete window.speechSynthesis; delete window.SpeechSynthesisUtterance;
});

// Resposta controlável: deixa o teste empurrar parciais e decidir quando ela termina.
function respostaControlada() {
    let parcial; let resolver; let rejeitar;
    chamarGemini.mockImplementationOnce((arg) => new Promise((ok, no) => { parcial = arg.aoReceberTexto; resolver = ok; rejeitar = no; }));
    return { parcial: (t) => act(() => parcial(t)), resolver: (t) => act(async () => { resolver(t); await Promise.resolve(); }), rejeitar: (e) => act(async () => { rejeitar(e); await Promise.resolve(); }) };
}

describe('botao 📞 modo conversa', () => {
    it('existe, com aria-pressed e rotulos', () => {
        montar();
        const b = botaoChamada();
        expect(b.getAttribute('aria-pressed')).toBe('false');
        expect(b.getAttribute('aria-label')).toMatch(/^Modo conversa/);
        clicar(b);
        expect(botaoChamada().getAttribute('aria-pressed')).toBe('true');
        expect(botaoChamada().getAttribute('aria-label')).toMatch(/^Desligar a chamada/);
    });
    it('ligar abre o microfone na hora', () => {
        montar(); clicar(botaoChamada());
        expect(instancias).toHaveLength(1);
        expect(ultimo().start).toHaveBeenCalled();
    });
    it('desligar sem nada ouvindo volta ao estado inicial', () => {
        montar(); clicar(botaoChamada());
        const r = ultimo(); fim(r); // reconhecimento acabou sem fala? (vira no-speech/encerra)
        if (botaoChamada().getAttribute('aria-pressed') === 'true') clicar(botaoChamada());
        expect(botaoChamada().getAttribute('aria-pressed')).toBe('false');
    });
});

describe('modo conversa - reabertura do microfone', () => {
    it('so reabre depois de a resposta chegar E a fala terminar', async () => {
        const resp = respostaControlada();
        montar(); clicar(botaoChamada());
        await dizer('quem é o Natsu');
        expect(chamarGemini).toHaveBeenCalledTimes(1);
        expect(instancias).toHaveLength(1);

        // streaming: primeira frase ja e falada antes da resposta terminar
        await resp.parcial('Natsu é um mago. Ele usa fogo');
        expect(falas.map(f => f.text)).toEqual(['Natsu é um mago.']);
        await resp.resolver('Natsu é um mago. Ele usa fogo.');
        expect(falas.map(f => f.text)).toEqual(['Natsu é um mago.', 'Ele usa fogo.']);

        // resposta chegou, mas ela ainda fala: nao reabre
        await esperar(400);
        expect(instancias).toHaveLength(1);
        act(() => falas[0].onend());
        await esperar(400);
        expect(instancias).toHaveLength(1);

        // acabou de falar: reabre apos ~250 ms (nao antes)
        act(() => falas[1].onend());
        expect(instancias).toHaveLength(1);
        await esperar(400);
        expect(instancias).toHaveLength(2);
        expect(ultimo().start).toHaveBeenCalled();
    });
    it('fala terminou antes da resposta (ainda carregando): so reabre quando carregar acabar', async () => {
        const resp = respostaControlada();
        montar(); clicar(botaoChamada());
        await dizer('o reino caiu');
        await resp.parcial('Primeira. segunda');
        act(() => falas[0].onend()); // fila esvaziou mas a resposta continua chegando
        await esperar(400);
        expect(instancias).toHaveLength(1);
        await resp.resolver('Primeira. segunda.');
        act(() => falas[1].onend());
        await esperar(400);
        expect(instancias).toHaveLength(2);
    });
    it('sem voz no navegador, reabre apos a resposta', async () => {
        delete window.speechSynthesis;
        const resp = respostaControlada();
        montar(); clicar(botaoChamada());
        await dizer('o reino caiu');
        await resp.resolver('Resposta curta.');
        await esperar(400);
        expect(instancias).toHaveLength(2);
    });
    it('fora da chamada nao reabre sozinho', async () => {
        const resp = respostaControlada();
        montar(); clicar(botaoMic());
        await dizer('o reino caiu');
        await resp.resolver('Ok.');
        acabarFalas();
        await esperar(400);
        expect(instancias).toHaveLength(1);
    });
    it('microfone aberto na mao durante a espera nao e aberto duas vezes', async () => {
        const resp = respostaControlada();
        montar(); clicar(botaoChamada());
        await dizer('o reino caiu');
        await resp.resolver('Ok.');
        acabarFalas(); // agenda reabrir em 250 ms
        clicar(botaoMic()); // abre na mao antes
        const antes = instancias.length;
        await esperar(400);
        expect(instancias).toHaveLength(antes);
    });
});

describe('modo conversa - encerramento', () => {
    // 📞 Silêncio não desliga mais: numa call a gente pensa antes de falar (services/chamadaSexta.js).
    it('no-speech na chamada: segue em chamada, sem aviso, e o microfone volta a ouvir', async () => {
        montar(); clicar(botaoChamada());
        act(() => ultimo().onerror({ error: 'no-speech' }));
        fim(ultimo());
        expect(botaoChamada().getAttribute('aria-pressed')).toBe('true');
        expect(window.alert).not.toHaveBeenCalled();
        await esperar(400);
        expect(instancias).toHaveLength(2);
        expect(ultimo().start).toHaveBeenCalled();
    });
    it('reabrir e ninguem falar: continua ouvindo', async () => {
        const resp = respostaControlada();
        montar(); clicar(botaoChamada());
        await dizer('o reino caiu');
        await resp.resolver('Ok.');
        acabarFalas();
        await esperar(400);
        expect(instancias).toHaveLength(2);
        fim(ultimo()); // terminou sem nenhuma fala
        expect(botaoChamada().getAttribute('aria-pressed')).toBe('true');
        await esperar(400);
        expect(instancias).toHaveLength(3);
    });
    it('minutos sem ninguem falar: a chamada cai sozinha com aviso', async () => {
        const agora = Date.now();
        const relogio = vi.spyOn(Date, 'now').mockReturnValue(agora);
        montar(); clicar(botaoChamada());
        relogio.mockReturnValue(agora + 4 * 60 * 1000);
        fim(ultimo()); // mais uma escuta sem fala, já depois do limite
        expect(botaoChamada().getAttribute('aria-pressed')).toBe('false');
        expect(window.alert).toHaveBeenCalledWith(expect.stringMatching(/encerrada/));
    });
    it('erro de microfone encerra a chamada e mostra o erro', () => {
        montar(); clicar(botaoChamada());
        act(() => ultimo().onerror({ error: 'not-allowed' }));
        expect(botaoChamada().getAttribute('aria-pressed')).toBe('false');
        expect(window.alert).toHaveBeenCalledWith(expect.stringMatching(/bloqueou o microfone/));
    });
    it('1º erro da IA avisa e volta a ouvir; o 2º seguido encerra a chamada e não reabre o microfone', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const resp = respostaControlada();
        montar(); clicar(botaoChamada());
        await dizer('o reino caiu');
        await resp.rejeitar(new Error('cota estourada'));
        await flush();
        expect(botaoChamada().getAttribute('aria-pressed')).toBe('true');
        await esperar(400);
        expect(instancias).toHaveLength(2);
        const resp2 = respostaControlada();
        await dizer('de novo');
        await resp2.rejeitar(new Error('cota estourada'));
        await flush();
        expect(botaoChamada().getAttribute('aria-pressed')).toBe('false');
        await esperar(400);
        expect(instancias).toHaveLength(2);
    });
});

describe('modo conversa - interromper com 🔇', () => {
    // A fala que começa durante o streaming liga o 🔇 (evento 'inicio' de services/falaSexta.js).
    it('enquanto ela fala (durante o streaming) o botao vira 🔇, corta a fala e ouve', async () => {
        const resp = respostaControlada();
        montar(); clicar(botaoChamada());
        await dizer('o reino caiu');
        await resp.parcial('Uma frase longa aqui. Outra frase');
        expect(botaoMic().textContent).toBe('🔇');
        expect(botaoMic().getAttribute('aria-label')).toBe('Interromper a Sexta-Feira e falar');
        expect(botaoMic().disabled).toBe(false); // habilitado mesmo com a resposta chegando
        const cancelamentos = window.speechSynthesis.cancel.mock.calls.length;
        clicar(botaoMic());
        expect(window.speechSynthesis.cancel.mock.calls.length).toBeGreaterThan(cancelamentos);
        expect(instancias).toHaveLength(2);
        expect(ultimo().start).toHaveBeenCalled();
        expect(botaoMic().textContent).toBe('🎤');
        expect(botaoMic().className).toContain('ouvindo');
    });
    // Mesmo bug acima: a interrupcao durante o streaming nao abre o microfone novo.
    it('fala capturada com a resposta ainda carregando entra na fila e e enviada depois', async () => {
        const resp = respostaControlada();
        montar(); clicar(botaoChamada());
        await dizer('primeira pergunta');
        await resp.parcial('Respondendo agora. mais');
        clicar(botaoMic()); // interrompe
        expect(instancias).toHaveLength(2);
        await dizer('segunda pergunta');
        expect(chamarGemini).toHaveBeenCalledTimes(1); // ainda carregando: nao enviou
        expect(campo().value).toBe('');
        chamarGemini.mockResolvedValueOnce('Resposta dois.');
        await resp.resolver('Respondendo agora. mais.');
        await flush();
        expect(chamarGemini).toHaveBeenCalledTimes(2);
        const texto = chamarGemini.mock.calls[1][0].contents.at(-1).parts[0].text;
        expect(texto).toContain('segunda pergunta');
        expect(screen.getByText('segunda pergunta')).toBeTruthy();
    });
});

describe('modo conversa - interromper depois da resposta', () => {
    it('resposta chegou e ela ainda fala: 🔇 corta a fala e ouve', async () => {
        const resp = respostaControlada();
        montar(); clicar(botaoChamada());
        await dizer('o reino caiu');
        await resp.resolver('Uma frase. Outra frase.');
        expect(botaoMic().textContent).toBe('🔇');
        expect(botaoMic().getAttribute('aria-label')).toBe('Interromper a Sexta-Feira e falar');
        clicar(botaoMic());
        expect(instancias).toHaveLength(2);
        expect(ultimo().start).toHaveBeenCalled();
        expect(botaoMic().className).toContain('ouvindo');
        // o fim das frases canceladas nao reabre outro microfone
        await esperar(400);
        expect(instancias).toHaveLength(2);
    });
});

describe('modo conversa - desligar', () => {
    it('desligar enquanto ouve descarta o que foi ouvido', async () => {
        montar(); clicar(botaoChamada());
        const r = ultimo();
        resultado(r, [res('isso nao deve ir', true)]);
        clicar(botaoChamada()); // desliga
        expect(botaoChamada().getAttribute('aria-pressed')).toBe('false');
        expect(r.stop).toHaveBeenCalled();
        fim(r); await flush();
        expect(chamarGemini).not.toHaveBeenCalled();
        expect(campo().value).toBe('');
    });
    it('desligar enquanto ela fala cala a voz e nao reabre o microfone', async () => {
        const resp = respostaControlada();
        montar(); clicar(botaoChamada());
        await dizer('o reino caiu');
        await resp.resolver('Resposta. Outra.');
        const c = window.speechSynthesis.cancel.mock.calls.length;
        clicar(botaoChamada());
        expect(window.speechSynthesis.cancel.mock.calls.length).toBeGreaterThan(c);
        await esperar(400);
        expect(instancias).toHaveLength(1);
        expect(botaoChamada().getAttribute('aria-pressed')).toBe('false');
    });
    it('desligar com fala na fila descarta a fila', async () => {
        const resp = respostaControlada();
        montar(); clicar(botaoChamada());
        await dizer('um');
        await resp.parcial('Falando agora. x');
        clicar(botaoMic());
        await dizer('dois');
        clicar(botaoChamada());
        chamarGemini.mockResolvedValue('nao deveria');
        await resp.resolver('Falando agora. x.');
        await flush();
        expect(chamarGemini).toHaveBeenCalledTimes(1);
    });
});

describe('AIFormContext - fala gradual', () => {
    it('fala a primeira frase antes de chamarGemini resolver (voz ligada)', async () => {
        localStorage.setItem('rpgSextaFeira_preferencias', JSON.stringify({ voz: true }));
        const resp = respostaControlada();
        montar();
        act(() => { fireEvent.change(campo(), { target: { value: 'o reino caiu' } }); });
        await act(async () => { fireEvent.click(screen.getByText('ENVIAR')); });
        expect(falas).toHaveLength(0);
        await resp.parcial('Olá, jogador. Vou pensar');
        expect(falas.map(f => f.text)).toEqual(['Olá, jogador.']);
        await resp.resolver('Olá, jogador. Vou pensar melhor.');
        expect(falas.map(f => f.text)).toEqual(['Olá, jogador.', 'Vou pensar melhor.']);
    });
    it('voz desligada e pergunta digitada: nao fala', async () => {
        chamarGemini.mockImplementationOnce(async (arg) => { arg.aoReceberTexto('Frase pronta. mais'); return 'Frase pronta. mais.'; });
        montar();
        act(() => { fireEvent.change(campo(), { target: { value: 'o reino caiu' } }); });
        await act(async () => { fireEvent.click(screen.getByText('ENVIAR')); });
        await flush();
        expect(falas).toHaveLength(0);
    });
    it('erro depois de frases faladas: o que foi falado fica, sem fala extra', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        localStorage.setItem('rpgSextaFeira_preferencias', JSON.stringify({ voz: true }));
        chamarGemini.mockImplementationOnce(async (arg) => { arg.aoReceberTexto('Primeira frase. resto'); throw new Error('caiu'); });
        montar();
        act(() => { fireEvent.change(campo(), { target: { value: 'sobre o reino' } }); });
        await act(async () => { fireEvent.click(screen.getByText('ENVIAR')); });
        await flush();
        expect(falas.map(f => f.text)).toEqual(['Primeira frase.']);
        expect(screen.getByText(/caiu/)).toBeTruthy();
    });
});
