import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderHook, render, screen, fireEvent, act, cleanup } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn(), listarModelosGemini: vi.fn() }));
vi.mock('../../services/capturaTela', () => ({ capturarTela: vi.fn(), registrarCapturador3D: vi.fn(() => () => {}) }));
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

import { AIFormProvider, useAIForm } from './AIFormContext';
import { AIChat } from './AISubComponents';
import useStore from '../../stores/useStore';
import { chamarGemini } from '../../services/sextaFeiraIA';
import { capturarTela } from '../../services/capturaTela';
import * as dados from '../../services/sextaFeiraDados';

const B64 = 'QUJDREVGR0hJSktMTU5PUA==';
const FOTO = { mimeType: 'image/jpeg', data: B64, rotulo: 'tela do app' };
const capitulos = () => [{ id: 1, titulo: 'Cap Um', tierList: [], arcos: [{ id: 11, titulo: 'A1', texto: 't' }] }];
const montar = (local) => renderHook(() => useAIForm(), {
    wrapper: ({ children }) => (local ? <AIFormProvider local={local}>{children}</AIFormProvider> : <AIFormProvider>{children}</AIFormProvider>),
});
const montarChat = (local) => render(<AIFormProvider local={local}><AIChat /></AIFormProvider>);

beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    [chamarGemini, capturarTela].forEach(m => m.mockReset());
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.carregarEventosFeedDesde.mockResolvedValue([]);
    dados.carregarTranscricoesDesde.mockResolvedValue([]);
    capturarTela.mockResolvedValue({ imagens: [FOTO] });
    chamarGemini.mockResolvedValue('Vejo sua tela.');
    useStore.setState({
        meuNome: 'Mestre', minhaFicha: { bio: {}, poderes: [], inventario: [] }, isMestre: true, mesaId: 'M1',
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, registrosCompartilhados: false,
        sextaFeiraPendentes: {}, sextaFeiraDecisoes: {}, sextaFeiraMemoria: {}, personagens: {},
        resumoTurnoMapa: null, cenario: null,
        loreCapitulosPresente: capitulos(), loreCapitulosFuturo: [],
        loreCapituloAtivoId: 1, loreArcoAtivoIdPresente: 11, loreCapFuturoAtivoId: null, loreArcoAtivoIdFuturo: null,
        abaAtiva: 'aba-grimorio', sextaGavetaAberta: false,
    });
});
afterEach(() => { cleanup(); });

async function enviar(r, texto) {
    if (texto !== undefined) act(() => r.current.setMensagem(texto));
    await act(async () => { await r.current.enviarMensagem(); });
}
const argsDaChamada = (i = 0) => chamarGemini.mock.calls[i][0];
const ultimoTurno = (a) => a.contents[a.contents.length - 1];

describe('verTela no contexto', () => {
    it('existe só na gaveta (podeVerTela)', () => {
        expect(montar('gaveta').result.current.podeVerTela).toBe(true);
        expect(montar('aba').result.current.podeVerTela).toBe(false);
        expect(montar().result.current.podeVerTela).toBe(false);
    });
    it('verTela começa desligado e alterna', () => {
        const { result } = montar('gaveta');
        expect(result.current.verTela).toBe(false);
        act(() => result.current.setVerTela(true));
        expect(result.current.verTela).toBe(true);
    });
});

describe('enviar com a tela', () => {
    it('captura e anexa inlineData ao último turno do usuário; texto original preservado', async () => {
        const { result: r } = montar('gaveta');
        act(() => r.current.setVerTela(true));
        await enviar(r, 'o que acha deste layout?');
        expect(capturarTela).toHaveBeenCalledTimes(1);
        const a = argsDaChamada();
        const ult = ultimoTurno(a);
        expect(ult.role).toBe('user');
        expect(ult.parts.some(p => p.text && p.text.includes('o que acha deste layout?'))).toBe(true);
        const img = ult.parts.find(p => p.inlineData);
        expect(img.inlineData).toEqual({ mimeType: 'image/jpeg', data: B64 });
        expect(ult.parts.some(p => p.text && p.text.includes('[Tela de quem fala'))).toBe(true);
        expect(ult.parts.some(p => p.text && /aba: /.test(p.text))).toBe(true);
    });
    it('a mensagem do histórico termina com "👁️ [Tela anexada]" e não contém base64', async () => {
        const { result: r } = montar('gaveta');
        act(() => r.current.setVerTela(true));
        await enviar(r, 'olha isso');
        const msg = r.current.historico.find(m => m.role === 'user');
        expect(msg.texto.endsWith('👁️ [Tela anexada]')).toBe(true);
        expect(msg.texto).toBe('olha isso\n👁️ [Tela anexada]');
        expect(JSON.stringify(r.current.historico)).not.toContain(B64);
    });
    it('o chat salvo não carrega o base64', async () => {
        const { result: r } = montar('gaveta');
        act(() => r.current.setVerTela(true));
        await enviar(r, 'olha');
        expect(JSON.stringify(localStorage)).not.toContain(B64);
        dados.salvarChat.mock.calls.forEach(c => expect(JSON.stringify(c)).not.toContain(B64));
    });
    it('texto vazio com verTela envia "O que você vê na minha tela?"', async () => {
        const { result: r } = montar('gaveta');
        act(() => r.current.setVerTela(true));
        await enviar(r, '');
        expect(chamarGemini).toHaveBeenCalledTimes(1);
        const msg = r.current.historico.find(m => m.role === 'user');
        expect(msg.texto).toBe('O que você vê na minha tela?\n👁️ [Tela anexada]');
        expect(ultimoTurno(argsDaChamada()).parts[0].text).toContain('O que você vê na minha tela?');
    });
    it('sem verTela e texto vazio não envia nada', async () => {
        const { result: r } = montar('gaveta');
        await enviar(r, '');
        expect(chamarGemini).not.toHaveBeenCalled();
        expect(capturarTela).not.toHaveBeenCalled();
    });
    it('a foto vale só para uma mensagem: verTela desliga depois de enviar', async () => {
        const { result: r } = montar('gaveta');
        act(() => r.current.setVerTela(true));
        await enviar(r, 'um');
        expect(r.current.verTela).toBe(false);
        await enviar(r, 'dois');
        expect(capturarTela).toHaveBeenCalledTimes(1);
        expect(ultimoTurno(argsDaChamada(1)).parts.some(p => p.inlineData)).toBe(false);
    });
    it('mensagem normal (sem verTela) não tem imagem nem marca', async () => {
        const { result: r } = montar('gaveta');
        await enviar(r, 'o reino caiu');
        expect(ultimoTurno(argsDaChamada()).parts.some(p => p.inlineData)).toBe(false);
        expect(r.current.historico.find(m => m.role === 'user').texto).toBe('o reino caiu');
    });
    it('na aba (não gaveta) verTela é ignorado mesmo se ligado: nada capturado', async () => {
        const { result: r } = montar('aba');
        act(() => r.current.setVerTela(true));
        await enviar(r, 'o reino caiu');
        expect(capturarTela).not.toHaveBeenCalled();
        expect(r.current.historico.find(m => m.role === 'user').texto).toBe('o reino caiu');
    });
    it('foto falhou: segue o envio, avisa a Sexta no texto e não anexa imagem', async () => {
        capturarTela.mockResolvedValue({ imagens: [], erro: 'canvas tainted' });
        const { result: r } = montar('gaveta');
        act(() => r.current.setVerTela(true));
        await enviar(r, 'olha');
        const ult = ultimoTurno(argsDaChamada());
        expect(ult.parts.some(p => p.inlineData)).toBe(false);
        expect(ult.parts[0].text).toMatch(/foto falhou: canvas tainted/);
    });
    it('duas fotos (página + cena 3D) viram duas partes', async () => {
        capturarTela.mockResolvedValue({ imagens: [FOTO, { ...FOTO, data: 'ZZZZZZZZZZZZZZZZZZZZ', rotulo: 'cena do Mapa 3D' }] });
        const { result: r } = montar('gaveta');
        act(() => r.current.setVerTela(true));
        await enviar(r, 'olha o mapa');
        expect(ultimoTurno(argsDaChamada()).parts.filter(p => p.inlineData)).toHaveLength(2);
    });
    it('sem chave: não captura e não envia', async () => {
        useStore.setState({ sextaFeiraConfig: {} });
        const { result: r } = montar('gaveta');
        act(() => r.current.setVerTela(true));
        await enviar(r, 'o reino caiu');
        expect(capturarTela).not.toHaveBeenCalled();
        expect(chamarGemini).not.toHaveBeenCalled();
    });
    it('↻ Tentar de novo refaz com a tela (tira foto nova)', async () => {
        chamarGemini.mockRejectedValueOnce(new Error('falhou')).mockResolvedValue('agora foi');
        const { result: r } = montar('gaveta');
        act(() => r.current.setVerTela(true));
        await enviar(r, 'olha');
        expect(capturarTela).toHaveBeenCalledTimes(1);
        await act(async () => { await r.current.tentarDeNovo(); });
        expect(capturarTela).toHaveBeenCalledTimes(2);
        expect(chamarGemini).toHaveBeenCalledTimes(2);
        expect(ultimoTurno(argsDaChamada(1)).parts.some(p => p.inlineData)).toBe(true);
        expect(r.current.historico.filter(m => m.role === 'user')).toHaveLength(1);
    });
});

describe('ferramenta olhar_a_tela', () => {
    const nomes = (a) => (a.ferramentas?.declaracoes || []).map(d => d.name);
    it('declarada só na gaveta', async () => {
        const g = montar('gaveta').result;
        await enviar(g, 'o reino caiu');
        expect(nomes(argsDaChamada(0))).toContain('olhar_a_tela');
        cleanup();
        const a = montar('aba').result;
        await enviar(a, 'o reino caiu');
        expect(nomes(argsDaChamada(1))).not.toContain('olhar_a_tela');
    });
    it('também declarada com "Dados da mesa" desligado (só na gaveta)', async () => {
        localStorage.setItem('rpgSextaFeira_preferencias', JSON.stringify({ mesa: false }));
        const g = montar('gaveta').result;
        await enviar(g, 'o reino caiu');
        expect(nomes(argsDaChamada(0))).toContain('olhar_a_tela');
        cleanup();
        const a = montar('aba').result;
        await enviar(a, 'o reino caiu');
        expect(nomes(argsDaChamada(1))).not.toContain('olhar_a_tela');
    });
    it('executar devolve __imagens com as fotos e dados da aba', async () => {
        let resultado;
        chamarGemini.mockImplementationOnce(async ({ ferramentas }) => { resultado = await ferramentas.executar('olhar_a_tela', { motivo: 'ver' }); return 'ok'; });
        const { result: r } = montar('gaveta');
        await enviar(r, 'o reino caiu');
        expect(capturarTela).toHaveBeenCalledTimes(1);
        expect(resultado.ok).toBe(true);
        expect(resultado.__imagens).toEqual([FOTO]);
        expect(resultado.fotos).toEqual(['tela do app']);
        expect(typeof resultado.aba).toBe('string');
    });
    it('foto falhou: a ferramenta devolve { erro } sem __imagens', async () => {
        capturarTela.mockResolvedValue({ imagens: [], erro: 'sem permissão' });
        let resultado;
        chamarGemini.mockImplementationOnce(async ({ ferramentas }) => { resultado = await ferramentas.executar('olhar_a_tela', {}); return 'ok'; });
        const { result: r } = montar('gaveta');
        await enviar(r, 'o reino caiu');
        expect(resultado).toEqual({ erro: 'sem permissão' });
    });
    it('na aba, se o modelo chamar mesmo assim, a ferramenta recusa sem capturar', async () => {
        let resultado;
        chamarGemini.mockImplementationOnce(async ({ ferramentas }) => { resultado = await ferramentas.executar('olhar_a_tela', {}); return 'ok'; });
        const { result: r } = montar('aba');
        await enviar(r, 'o reino caiu');
        expect(resultado.erro).toMatch(/gaveta/);
        expect(capturarTela).not.toHaveBeenCalled();
    });
});

describe('AIChat - botão 👁️ e chip', () => {
    const botao = () => screen.queryByRole('button', { name: 'Mostrar a tela para a Sexta-Feira' });
    it('só aparece na gaveta', () => {
        montarChat('gaveta');
        expect(botao()).toBeTruthy();
        cleanup();
        montarChat('aba');
        expect(botao()).toBeNull();
    });
    it('clicar liga (aria-pressed), mostra o chip, e o ✕ do chip desliga', () => {
        montarChat('gaveta');
        expect(botao().getAttribute('aria-pressed')).toBe('false');
        expect(screen.queryByText(/leva uma foto da sua tela/)).toBeNull();
        fireEvent.click(botao());
        expect(botao().getAttribute('aria-pressed')).toBe('true');
        expect(screen.getByText(/leva uma foto da sua tela/)).toBeTruthy();
        fireEvent.click(screen.getByRole('button', { name: 'Não mandar a tela' }));
        expect(botao().getAttribute('aria-pressed')).toBe('false');
        expect(screen.queryByText(/leva uma foto da sua tela/)).toBeNull();
    });
    it('clicar de novo no 👁️ também desliga', () => {
        montarChat('gaveta');
        fireEvent.click(botao()); fireEvent.click(botao());
        expect(botao().getAttribute('aria-pressed')).toBe('false');
    });
    it('com a tela ligada, ENVIAR habilita mesmo sem texto e envia a pergunta padrão', async () => {
        montarChat('gaveta');
        const enviarBtn = screen.getByRole('button', { name: 'ENVIAR' });
        expect(enviarBtn.disabled).toBe(true);
        fireEvent.click(botao());
        expect(enviarBtn.disabled).toBe(false);
        await act(async () => { fireEvent.click(enviarBtn); });
        expect(chamarGemini).toHaveBeenCalledTimes(1);
        expect(capturarTela).toHaveBeenCalledTimes(1);
        expect(screen.getByText(/O que você vê na minha tela\?/)).toBeTruthy();
        expect(screen.getByText(/\[Tela anexada\]/)).toBeTruthy();
        expect(botao().getAttribute('aria-pressed')).toBe('false');
    });
});
