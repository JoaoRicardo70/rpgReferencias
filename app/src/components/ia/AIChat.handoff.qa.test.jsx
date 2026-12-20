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
import { lerChamada, reiniciarChamadaParaTeste } from '../../services/chamadaSexta';

const campo = () => screen.getByLabelText('Mensagem para a Sexta-Feira');
const montar = (local) => render(<AIFormProvider local={local}><AIChat /></AIFormProvider>);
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


describe('troca de chat durante a chamada (aba Oráculo para gaveta)', () => {
    it('o 📞 continua apertado, o microfone reabre e a fala segue pelo novo chat', async () => {
        chamarGemini.mockResolvedValue('Oi!');
        const a = montar('aba');
        clicar(botaoChamada());
        expect(botaoChamada().getAttribute('aria-pressed')).toBe('true');
        expect(instancias).toHaveLength(1);

        a.unmount();
        // Sem chat na tela, a chamada segue de pé.
        expect(lerChamada().emChamada).toBe(true);
        expect(lerChamada().semChat).toBe(true);

        montar('gaveta');
        expect(botaoChamada().getAttribute('aria-pressed')).toBe('true');
        expect(lerChamada().semChat).toBe(false);
        await esperar(600);
        // O microfone antigo foi fechado pelo unmount ou segue aberto: em qualquer caso há um ouvindo agora.
        expect(lerChamada().ouvindo).toBe(true);

        await dizer('olá gaveta');
        expect(chamarGemini).toHaveBeenCalledTimes(1);
        expect(JSON.stringify(chamarGemini.mock.calls[0][0])).toContain('olá gaveta');
        expect(botaoChamada().getAttribute('aria-pressed')).toBe('true');
    });

    it('fala ouvida durante o vazio entre os chats e entregue ao novo chat', async () => {
        chamarGemini.mockResolvedValue('Certo.');
        const a = montar('aba');
        clicar(botaoChamada());
        const rec = ultimo();
        a.unmount();
        const r = [{ transcript: 'ficou no ar' }]; r.isFinal = true;
        act(() => { rec.onresult?.({ resultIndex: 0, results: [r] }); rec.onend?.(); });
        await flush();
        expect(chamarGemini).not.toHaveBeenCalled();
        montar('gaveta');
        await esperar(50);
        await flush();
        expect(chamarGemini).toHaveBeenCalledTimes(1);
        expect(JSON.stringify(chamarGemini.mock.calls[0][0])).toContain('ficou no ar');
    });

    it('desligar no novo chat encerra a chamada de verdade', async () => {
        const a = montar('aba');
        clicar(botaoChamada());
        a.unmount();
        montar('gaveta');
        clicar(botaoChamada());
        expect(botaoChamada().getAttribute('aria-pressed')).toBe('false');
        expect(lerChamada().emChamada).toBe(false);
    });
});
