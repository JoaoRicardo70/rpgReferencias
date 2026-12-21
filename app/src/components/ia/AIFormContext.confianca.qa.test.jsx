import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, waitFor, within, renderHook, act } from '@testing-library/react';

const auth = vi.hoisted(() => ({ currentUser: { email: 'natsu@x' } }));
vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth }));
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

import { AIChat } from './AISubComponents';
import { AIFormProvider, useAIForm } from './AIFormContext';
import useStore from '../../stores/useStore';
import * as dados from '../../services/sextaFeiraDados';
import { chamarGemini } from '../../services/sextaFeiraIA';
import { salvarFichaSilencioso } from '../../services/firebase-sync';
import { set, get } from 'firebase/database';

const capitulos = [{ id: 1, titulo: 'Cap P', tierList: [], arcos: [{ id: 11, titulo: 'Arco', texto: 'texto' }] }];
const fichaBase = () => ({
    bio: { raca: 'Humano', classe: 'Guerreiro' },
    vida: { base: 5000000, atual: 5000000 }, mana: { base: 50000000, atual: 50000000 },
    aura: { base: 50000000, atual: 50000000 }, chakra: { base: 50000000, atual: 50000000 },
    corpo: { base: 50000000, atual: 50000000 }, forca: { base: 1000000 },
    poderes: [], inventario: [], passivas: [], seresSelados: [], ataquesElementais: [], combate: {}, supressaoPoder: 100,
});
const HAB = ['propor_habilidade', { nome: 'Golpe Solar', categoria: 'habilidade', dadosQtd: 2, dadosFaces: 6, custoPercentual: 10 }];
const NPC = ['propor_npc', { nome: 'Ogro Rei', ameaca: 'chefe', vitais: { vida: 10 }, poderes: [{ nome: 'Soco', categoria: 'habilidade', dadosQtd: 1, dadosFaces: 6, custoPercentual: 5 }] }];

function gemini(chamadas) {
    chamarGemini.mockImplementation(async ({ ferramentas }) => {
        for (const [nome, args] of chamadas) await ferramentas.executar(nome, args);
        return 'Preparei.';
    });
}
const cartao = () => document.querySelector('.sexta-criacao');
async function enviarUI(chamadas) {
    gemini(chamadas);
    fireEvent.change(screen.getByLabelText('Mensagem para a Sexta-Feira'), { target: { value: 'crie algo' } });
    fireEvent.click(screen.getByText('ENVIAR'));
    await waitFor(() => expect(cartao()).not.toBeNull());
}
const montarUI = () => render(<AIFormProvider><AIChat /></AIFormProvider>);
const wrapper = ({ children }) => <AIFormProvider>{children}</AIFormProvider>;
async function pedirHook(r, chamadas) {
    gemini(chamadas);
    act(() => r.current.setMensagem('crie'));
    await act(async () => { await r.current.enviarMensagem(); });
    const idx = r.current.historico.length - 1;
    return { idx, proposta: r.current.historico[idx].propostas?.[0] };
}
const como = (meuNome, isMestre, email) => {
    auth.currentUser = email === null ? null : { email };
    useStore.setState({ meuNome, isMestre, minhaFicha: fichaBase() });
};

beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    [chamarGemini, set, get, dados.enviarPendente, dados.anexarNaFicha, dados.reivindicarPendente, dados.registrarDecisao].forEach(m => m.mockReset());
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.carregarEventosFeedDesde.mockResolvedValue([]);
    dados.carregarTranscricoesDesde.mockResolvedValue([]);
    dados.enviarPendente.mockResolvedValue({});
    dados.anexarNaFicha.mockResolvedValue();
    dados.registrarDecisao.mockResolvedValue();
    set.mockResolvedValue();
    dialogos.confirmar.mockResolvedValue(true);
    auth.currentUser = { email: 'natsu@x' };
    window.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }); // sem animacao de montagem
    useStore.setState({
        meuNome: 'Natsu', minhaFicha: fichaBase(), isMestre: false, mesaId: 'M1', registrosCompartilhados: false,
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, sextaFeiraMemoria: {}, sextaFeiraPendentes: {}, sextaFeiraDecisoes: {},
        personagens: { Ana: fichaBase(), Bruno: fichaBase() }, resumoTurnoMapa: null, cenario: null,
        loreCapitulosPresente: capitulos, loreCapitulosFuturo: [],
        loreCapituloAtivoId: 1, loreArcoAtivoIdPresente: 11, loreCapFuturoAtivoId: null, loreArcoAtivoIdFuturo: null,
    });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('cartao: quem monta e quem envia', () => {
    it('Natsu logado como natsu ve "Montar na ficha" no cartao da propria ficha', async () => {
        montarUI();
        await enviarUI([HAB]);
        expect(within(cartao()).getByText('🛠️ Montar na ficha')).toBeTruthy();
        expect(within(cartao()).queryByText('📨 Enviar para aprovação')).toBeNull();
    });
    it('Natsu com outro login ve "Enviar para aprovacao"', async () => {
        como('Natsu', false, 'impostor@x');
        montarUI();
        await enviarUI([HAB]);
        expect(within(cartao()).getByText('📨 Enviar para aprovação')).toBeTruthy();
        expect(within(cartao()).queryByText('🛠️ Montar na ficha')).toBeNull();
    });
    it('Natsu sem usuario logado (auth.currentUser nulo) tambem so envia', async () => {
        como('Natsu', false, null);
        montarUI();
        await enviarUI([HAB]);
        expect(within(cartao()).getByText('📨 Enviar para aprovação')).toBeTruthy();
    });
    it('jogador comum envia para aprovacao', async () => {
        como('Ana', false, 'ana@x');
        montarUI();
        await enviarUI([HAB]);
        expect(within(cartao()).getByText('📨 Enviar para aprovação')).toBeTruthy();
    });
    it('nick do login e comparado antes do @ (email com maiusculas)', async () => {
        como('Natsu Ackermann', false, 'NATSU@gmail.com');
        montarUI();
        await enviarUI([HAB]);
        expect(within(cartao()).getByText('🛠️ Montar na ficha')).toBeTruthy();
    });
    it('Natsu logado nao pode aplicar cartao na ficha de outro nem NPC (usa o contexto)', async () => {
        const { result } = renderHook(() => useAIForm(), { wrapper });
        expect(result.current.podeAplicar({ tipo: 'poder', alvo: 'Ana' })).toBe(false);
        expect(result.current.podeAplicar({ tipo: 'npc' })).toBe(false);
        expect(result.current.podeAplicar({ tipo: 'poder', alvo: 'Natsu' })).toBe(true);
        expect(result.current.confianca).toBe('total');
    });
});

describe('toggle ⚡ Protocolo total', () => {
    it('aparece para Natsu logado e para o Mestre', async () => {
        montarUI();
        expect(screen.getByText('⚡ Protocolo total')).toBeTruthy();
        cleanup();
        como('Zé', true, 'ze@x');
        montarUI();
        expect(screen.getByText('⚡ Protocolo total')).toBeTruthy();
    });
    it('nao aparece para jogador comum nem Natsu com outro login', () => {
        como('Ana', false, 'ana@x');
        montarUI();
        expect(screen.queryByText('⚡ Protocolo total')).toBeNull();
        cleanup();
        como('Natsu', false, 'outro@x');
        montarUI();
        expect(screen.queryByText('⚡ Protocolo total')).toBeNull();
    });
    it('clicar liga (aria-pressed) e persiste', () => {
        montarUI();
        const b = screen.getByText('⚡ Protocolo total');
        expect(b.getAttribute('aria-pressed')).toBe('false');
        fireEvent.click(b);
        expect(screen.getByText('⚡ Protocolo total').getAttribute('aria-pressed')).toBe('true');
        expect(localStorage.getItem('rpgSextaFeira_preferencias')).toContain('"protocoloTotal":true');
    });
});

describe('Protocolo total: auto-aplicacao', () => {
    it('ligado: o cartao e aplicado sozinho apos a resposta (Natsu na propria ficha)', async () => {
        const { result } = renderHook(() => useAIForm(), { wrapper });
        act(() => result.current.alternarPreferencia('protocoloTotal'));
        const { idx } = await pedirHook(result, [HAB]);
        await waitFor(() => expect(result.current.historico[idx].propostas[0].estado).toBe('aplicada'));
        expect(useStore.getState().minhaFicha.poderes.map(p => p.nome)).toEqual(['Golpe Solar']);
        expect(salvarFichaSilencioso).toHaveBeenCalled();
    });
    it('desligado: o cartao fica "nova"', async () => {
        const { result } = renderHook(() => useAIForm(), { wrapper });
        const { idx } = await pedirHook(result, [HAB]);
        await new Promise(r => setTimeout(r, 50));
        expect(result.current.historico[idx].propostas[0].estado).toBe('nova');
        expect(useStore.getState().minhaFicha.poderes).toHaveLength(0);
    });
    it('ligado mas Natsu com outro login: nao aplica (preferencia salva no navegador)', async () => {
        localStorage.setItem('rpgSextaFeira_preferencias', JSON.stringify({ lore: true, mesa: true, memoria: true, voz: false, protocoloTotal: true }));
        como('Natsu', false, 'impostor@x');
        const { result } = renderHook(() => useAIForm(), { wrapper });
        const { idx } = await pedirHook(result, [HAB]);
        await new Promise(r => setTimeout(r, 50));
        expect(result.current.historico[idx].propostas[0].estado).toBe('nova');
        expect(useStore.getState().minhaFicha.poderes).toHaveLength(0);
    });
    it('ligado, criador pedindo para outro personagem: nao aplica sozinho', async () => {
        const { result } = renderHook(() => useAIForm(), { wrapper });
        act(() => result.current.alternarPreferencia('protocoloTotal'));
        const { idx } = await pedirHook(result, [['propor_habilidade', { nome: 'X', categoria: 'habilidade', alvo: 'Ana' }]]);
        await new Promise(r => setTimeout(r, 50));
        expect(result.current.historico[idx]?.propostas?.[0]?.estado ?? 'nova').toBe('nova');
    });
    it('Mestre com protocolo ligado cria o NPC sozinho', async () => {
        como('Zé', true, 'ze@x');
        const { result } = renderHook(() => useAIForm(), { wrapper });
        act(() => result.current.alternarPreferencia('protocoloTotal'));
        const { idx } = await pedirHook(result, [NPC]);
        await waitFor(() => expect(result.current.historico[idx].propostas[0].estado).toBe('aplicada'));
        expect(set).toHaveBeenCalledWith('mesas/M1/personagens/Ogro Rei', expect.objectContaining({ isNPC: true }));
    });
});

describe('NPC do Mestre', () => {
    beforeEach(() => { como('Zé', true, 'ze@x'); });
    it('cartao mostra "👹 Criar na mesa" e clicar grava no caminho certo com ficha isNPC', async () => {
        montarUI();
        await enviarUI([NPC]);
        expect(cartao().textContent).toContain('Ficha de NPC');
        expect(cartao().textContent).toContain('Ogro Rei');
        fireEvent.click(within(cartao()).getByText('👹 Criar na mesa'));
        await waitFor(() => expect(set).toHaveBeenCalledTimes(1));
        const [caminho, ficha] = set.mock.calls[0];
        expect(caminho).toBe('mesas/M1/personagens/Ogro Rei');
        expect(ficha).toMatchObject({ isNPC: true, criadoPelaSexta: true, bio: expect.objectContaining({ mesa: 'npc' }) });
        expect(ficha.vida).toMatchObject({ base: 10000, atual: 10000 });
        expect(ficha.poderes.map(p => p.nome)).toEqual(['📖 Linhagem & Lore', 'Soco']);
        expect(typeof ficha.dataCriacao).toBe('number');
        await waitFor(() => expect(cartao().className).toContain('sexta-criacao-aplicada'));
        expect(within(cartao()).getByText('↩️ Desfazer')).toBeTruthy();
    });
    it('nome com caracteres invalidos e sanitizado no caminho', async () => {
        const { result } = renderHook(() => useAIForm(), { wrapper });
        const { idx, proposta } = await pedirHook(result, [['propor_npc', { nome: 'Dr. A/B#C', ameaca: 'comum' }]]);
        await act(async () => { await result.current.aplicarProposta(idx, proposta.id); });
        expect(set.mock.calls[0][0]).toBe('mesas/M1/personagens/Dr_ A_B_C');
    });
    it('nome ja existente pergunta; recusar nao grava', async () => {
        useStore.setState({ personagens: { 'Ogro Rei': fichaBase() } });
        dialogos.confirmar.mockResolvedValue(false);
        const { result } = renderHook(() => useAIForm(), { wrapper });
        const { idx, proposta } = await pedirHook(result, [NPC]);
        let ok;
        await act(async () => { ok = await result.current.aplicarProposta(idx, proposta.id); });
        expect(ok).toBe(false);
        expect(dialogos.confirmar).toHaveBeenCalled();
        expect(set).not.toHaveBeenCalled();
        expect(result.current.historico[idx].propostas[0].estado).toBe('nova');
    });
    it('nome ja existente e confirmado: sobrescreve', async () => {
        useStore.setState({ personagens: { 'Ogro Rei': fichaBase() } });
        const { result } = renderHook(() => useAIForm(), { wrapper });
        const { idx, proposta } = await pedirHook(result, [NPC]);
        await act(async () => { await result.current.aplicarProposta(idx, proposta.id); });
        expect(set).toHaveBeenCalledTimes(1);
    });
    it('falha do Firebase: erro avisado e cartao continua nova', async () => {
        set.mockRejectedValue(new Error('offline'));
        const { result } = renderHook(() => useAIForm(), { wrapper });
        const { idx, proposta } = await pedirHook(result, [NPC]);
        let ok;
        await act(async () => { ok = await result.current.aplicarProposta(idx, proposta.id); });
        expect(ok).toBe(false);
        expect(dialogos.avisar).toHaveBeenCalledWith(expect.stringContaining('offline'), 'erro');
        expect(result.current.historico[idx].propostas[0].estado).toBe('nova');
    });
    it('Natsu logado (nao Mestre) nao consegue aplicar NPC', async () => {
        como('Natsu', false, 'natsu@x');
        const { result } = renderHook(() => useAIForm(), { wrapper });
        const { proposta } = await pedirHook(result, [NPC]);
        expect(proposta).toBeUndefined(); // propor_npc recusado para nao-Mestre
        expect(set).not.toHaveBeenCalled();
    });

    describe('desfazer', () => {
        async function criado() {
            const { result } = renderHook(() => useAIForm(), { wrapper });
            const { idx, proposta } = await pedirHook(result, [NPC]);
            await act(async () => { await result.current.aplicarProposta(idx, proposta.id); });
            const dataCriacao = set.mock.calls[0][1].dataCriacao;
            set.mockClear();
            return { result, idx, id: proposta.id, dataCriacao };
        }
        it('apaga (set null) quando dataCriacao confere e reabre o cartao', async () => {
            const { result, idx, id, dataCriacao } = await criado();
            get.mockResolvedValue({ exists: () => true, val: () => ({ dataCriacao }) });
            let ok;
            await act(async () => { ok = await result.current.desfazerProposta(idx, id); });
            expect(ok).toBe(true);
            expect(set).toHaveBeenCalledWith('mesas/M1/personagens/Ogro Rei', null);
            expect(result.current.historico[idx].propostas[0].estado).toBe('nova');
        });
        it('NAO apaga quando dataCriacao e outra (ficha foi trocada) e avisa', async () => {
            const { result, idx, id, dataCriacao } = await criado();
            get.mockResolvedValue({ exists: () => true, val: () => ({ dataCriacao: dataCriacao + 1 }) });
            await act(async () => { await result.current.desfazerProposta(idx, id); });
            expect(set).not.toHaveBeenCalled();
            expect(dialogos.avisar).toHaveBeenCalledWith(expect.stringContaining('nada foi apagado'));
            expect(result.current.historico[idx].propostas[0].estado).toBe('nova');
        });
        it('NAO apaga quando a ficha nao existe mais ou nao tem dataCriacao', async () => {
            const { result, idx, id } = await criado();
            get.mockResolvedValue({ exists: () => false, val: () => null });
            await act(async () => { await result.current.desfazerProposta(idx, id); });
            expect(set).not.toHaveBeenCalled();
        });
        it('usuario cancela a confirmacao: nada acontece e o cartao segue aplicado', async () => {
            const { result, idx, id } = await criado();
            dialogos.confirmar.mockResolvedValue(false);
            let ok;
            await act(async () => { ok = await result.current.desfazerProposta(idx, id); });
            expect(ok).toBe(false);
            expect(get).not.toHaveBeenCalled();
            expect(set).not.toHaveBeenCalled();
            expect(result.current.historico[idx].propostas[0].estado).toBe('aplicada');
        });
        it('erro no get: avisa erro e mantem aplicado', async () => {
            const { result, idx, id } = await criado();
            get.mockRejectedValue(new Error('rede'));
            await act(async () => { await result.current.desfazerProposta(idx, id); });
            expect(dialogos.avisar).toHaveBeenCalledWith(expect.stringContaining('rede'), 'erro');
            expect(result.current.historico[idx].propostas[0].estado).toBe('aplicada');
        });
    });
});
