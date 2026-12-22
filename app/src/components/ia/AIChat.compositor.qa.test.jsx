import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';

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
import { ATALHOS_JOGADOR } from '../../core/sextaFeira';
import { NIVEIS_RACIOCINIO, DICAS_RACIOCINIO } from '../../core/raciocinioSexta';

const montar = () => render(<AIFormProvider><AIChat /></AIFormProvider>);
const campo = () => screen.getByLabelText('Mensagem para a Sexta-Feira');
const grupo = () => screen.getByRole('group', { name: 'Perguntas rápidas' });
const seletor = () => screen.getByRole('combobox', { name: 'Raciocínio da Sexta-Feira' });
const medida = (el, nome, valor) => Object.defineProperty(el, nome, { configurable: true, get: () => valor });

beforeEach(() => {
    localStorage.clear();
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    chamarGemini.mockReset();
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    useStore.setState({
        meuNome: 'Ana', minhaFicha: {}, isMestre: false, mesaId: 'M1', registrosCompartilhados: false,
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'gemini-3.8-flash' }, sextaFeiraMemoria: {}, personagens: {},
        resumoTurnoMapa: null, cenario: null, loreCapitulosPresente: [], loreCapitulosFuturo: [],
    });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('AtalhosChat', () => {
    it('grupo com um chip por atalho; icone escondido do leitor de tela', () => {
        montar();
        const chips = within(grupo()).getAllByRole('button');
        expect(chips).toHaveLength(ATALHOS_JOGADOR.length);
        chips.forEach((c, i) => {
            expect(c.title).toBe(ATALHOS_JOGADOR[i].texto);
            expect(c.querySelector('.sexta-atalho-icone').getAttribute('aria-hidden')).toBe('true');
            expect(c.textContent).toBe(ATALHOS_JOGADOR[i].rotulo);
        });
    });
    it('roda vertical rola de lado e so segura o evento quando rolou', () => {
        montar();
        const faixa = grupo();
        medida(faixa, 'scrollWidth', 500); medida(faixa, 'clientWidth', 100);
        let pos = 0;
        Object.defineProperty(faixa, 'scrollLeft', { configurable: true, get: () => pos, set: (v) => { pos = Math.max(0, Math.min(400, v)); } });
        const roda = (init) => { const e = new WheelEvent('wheel', { cancelable: true, ...init }); faixa.dispatchEvent(e); return e.defaultPrevented; };
        expect(roda({ deltaY: 50 })).toBe(true);
        expect(pos).toBe(50);
        expect(roda({ deltaX: 80, deltaY: 10 })).toBe(false);
        expect(pos).toBe(50);
        pos = 400;
        expect(roda({ deltaY: 50 })).toBe(false); // ja no fim: a pagina pode rolar
        fireEvent.scroll(faixa);
        expect(faixa.dataset.maisEsquerda).toBe('1');
        expect(faixa.dataset.maisDireita).toBe('0');
    });
    it('sem sobra nao intercepta a roda', () => {
        montar();
        const e = new WheelEvent('wheel', { cancelable: true, deltaY: 50 });
        grupo().dispatchEvent(e);
        expect(e.defaultPrevented).toBe(false);
    });
    it('remove o ouvinte de roda (nao passivo) e desliga os observadores ao desmontar', () => {
        const desligados = vi.fn();
        let criados = 0;
        vi.stubGlobal('ResizeObserver', class { constructor() { criados++; } observe() {} disconnect() { desligados(); } });
        const add = vi.spyOn(HTMLElement.prototype, 'addEventListener');
        const rem = vi.spyOn(HTMLElement.prototype, 'removeEventListener');
        const { unmount } = montar();
        const daFaixa = (spy) => spy.mock.calls.filter((c, i) => c[0] === 'wheel' && spy.mock.contexts[i].classList?.contains('sexta-atalhos'));
        const postos = daFaixa(add);
        expect(postos.length).toBeGreaterThan(0);
        expect(postos.at(-1)[2]).toEqual({ passive: false });
        unmount();
        const tirados = daFaixa(rem).map(c => c[1]);
        postos.forEach(c => expect(tirados).toContain(c[1]));
        expect(criados).toBeGreaterThanOrEqual(2);
        expect(desligados).toHaveBeenCalledTimes(criados);
    });
});

describe('CampoMensagem / compositor', () => {
    it('placeholder, uma linha e botao ENVIAR desabilitado ate ter texto', () => {
        montar();
        expect(campo().placeholder).toBe('Fale com a Sexta… (@ menciona)');
        expect(campo().getAttribute('rows')).toBe('1');
        const enviar = screen.getByRole('button', { name: 'ENVIAR' });
        expect(enviar.disabled).toBe(true);
        fireEvent.change(campo(), { target: { value: 'a', selectionStart: 1 } });
        expect(enviar.disabled).toBe(false);
    });
    it('cresce com o texto, soma a borda, para em 180px e encolhe', () => {
        let conteudo = 40;
        vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(42);
        vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(40);
        montar();
        medida(campo(), 'scrollHeight', 0);
        Object.defineProperty(campo(), 'scrollHeight', { configurable: true, get: () => conteudo });
        const digitar = (v) => fireEvent.change(campo(), { target: { value: v, selectionStart: v.length } });
        conteudo = 90; digitar('a\nb\nc');
        expect(campo().style.height).toBe('92px');
        conteudo = 900; digitar('x\n'.repeat(50));
        expect(campo().style.height).toBe('180px');
        conteudo = 40; digitar('');
        expect(campo().style.height).toBe('42px');
    });
    it('Enter envia e Shift+Enter nao', async () => {
        chamarGemini.mockResolvedValue('r');
        montar();
        fireEvent.change(campo(), { target: { value: 'pergunta', selectionStart: 8 } });
        fireEvent.keyDown(campo(), { key: 'Enter', shiftKey: true });
        expect(chamarGemini).not.toHaveBeenCalled();
        await act(async () => { fireEvent.keyDown(campo(), { key: 'Enter' }); });
        expect(chamarGemini).toHaveBeenCalledTimes(1);
    });
});

describe('seletor de raciocinio', () => {
    it('mostra as 4 opcoes, muda a preferencia e a dica, e vale no proximo envio', async () => {
        chamarGemini.mockResolvedValue('r');
        montar();
        expect(seletor().value).toBe('auto');
        expect([...seletor().options].map(o => o.value)).toEqual(NIVEIS_RACIOCINIO);
        fireEvent.change(seletor(), { target: { value: 'profundo' } });
        expect(seletor().value).toBe('profundo');
        expect(seletor().closest('label').title).toBe(DICAS_RACIOCINIO.profundo);
        expect(JSON.parse(localStorage.getItem('rpgSextaFeira_preferencias')).raciocinio).toBe('profundo');
        await act(async () => { fireEvent.click(within(grupo()).getAllByRole('button')[0]); });
        expect(chamarGemini.mock.calls[0][0].maxRodadas).toBe(8);
    });
    it('desabilitado (com os chips) enquanto ela responde', async () => {
        chamarGemini.mockImplementation(() => new Promise(() => {}));
        montar();
        await act(async () => { fireEvent.click(within(grupo()).getAllByRole('button')[0]); });
        expect(seletor().disabled).toBe(true);
        within(grupo()).getAllByRole('button').forEach(b => expect(b.disabled).toBe(true));
    });
});
