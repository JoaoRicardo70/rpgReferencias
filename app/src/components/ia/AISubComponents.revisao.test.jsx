import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, waitFor, within, act } from '@testing-library/react';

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
    anexarNaFicha: vi.fn(), enviarPendente: vi.fn(), registrarDecisao: vi.fn(), reivindicarPendente: vi.fn(), removerDaFicha: vi.fn(),
}));

import { AIChat } from './AISubComponents';
import { AIFormProvider } from './AIFormContext';
import useStore from '../../stores/useStore';
import * as dados from '../../services/sextaFeiraDados';
import { chamarGemini } from '../../services/sextaFeiraIA';
import { salvarFichaSilencioso } from '../../services/firebase-sync';

const capitulos = [{ id: 1, titulo: 'Cap P', tierList: [], arcos: [{ id: 11, titulo: 'Arco', texto: 'texto' }] }];
const fichaBase = () => ({
    bio: { raca: 'Humano', classe: 'Guerreiro' },
    vida: { base: 5000000, atual: 5000000 }, mana: { base: 50000000, atual: 50000000 },
    aura: { base: 50000000, atual: 50000000 }, chakra: { base: 50000000, atual: 50000000 },
    corpo: { base: 50000000, atual: 50000000 }, forca: { base: 1000000 },
    poderes: [], inventario: [], passivas: [], seresSelados: [], ataquesElementais: [], combate: {}, supressaoPoder: 100,
});
const montar = () => render(<AIFormProvider><AIChat /></AIFormProvider>);

function gemini(chamadas) {
    chamarGemini.mockImplementation(async ({ ferramentas }) => {
        for (const [nome, args] of chamadas) await ferramentas.executar(nome, args);
        return 'Preparei a proposta.';
    });
}
async function enviar(chamadas) {
    gemini(chamadas);
    fireEvent.change(screen.getByLabelText('Mensagem para a Sexta-Feira'), { target: { value: 'crie algo' } });
    fireEvent.click(screen.getByText('ENVIAR'));
    await waitFor(() => expect(document.querySelector('.sexta-criacao')).not.toBeNull());
}
const cartao = () => document.querySelector('.sexta-criacao');

beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    [chamarGemini, dados.removerDaFicha, dados.enviarPendente, dados.anexarNaFicha, dados.reivindicarPendente, dados.registrarDecisao].forEach(m => m.mockReset());
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.carregarEventosFeedDesde.mockResolvedValue([]);
    dados.carregarTranscricoesDesde.mockResolvedValue([]);
    dados.enviarPendente.mockResolvedValue({});
    dados.anexarNaFicha.mockResolvedValue();
    dados.registrarDecisao.mockResolvedValue();
    vi.spyOn(window, 'alert').mockImplementation(() => {});
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    useStore.setState({
        meuNome: 'Ana', minhaFicha: fichaBase(), isMestre: false, mesaId: 'M1', registrosCompartilhados: false,
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, sextaFeiraMemoria: {}, sextaFeiraPendentes: {}, sextaFeiraDecisoes: {},
        personagens: { Bruno: fichaBase() }, resumoTurnoMapa: null, cenario: null,
        loreCapitulosPresente: capitulos, loreCapitulosFuturo: [],
        loreCapituloAtivoId: 1, loreArcoAtivoIdPresente: 11, loreCapFuturoAtivoId: null, loreArcoAtivoIdFuturo: null,
    });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });


const poder = (over = {}) => ['propor_habilidade', { nome: 'Golpe Solar', descricao: 'Um golpe', categoria: 'poder', dadosQtd: 4, dadosFaces: 8, custoPercentual: 10, ...over }];
let n = 0;
// Um turno de conversa: o "Gemini" chama as ferramentas (chamadas pode ser função que recebe o id do cartão visível).
async function turno(chamadas, esperaCartoes) {
    const antes = document.querySelectorAll('.sexta-msg-ai').length;
    const resultados = [];
    chamarGemini.mockImplementationOnce(async ({ ferramentas }) => {
        for (const [nome, args] of chamadas) resultados.push(await ferramentas.executar(nome, args));
        return 'Preparei.';
    });
    fireEvent.change(screen.getByLabelText('Mensagem para a Sexta-Feira'), { target: { value: `pedido ${n++}` } });
    fireEvent.click(screen.getByText('ENVIAR'));
    await waitFor(() => expect(document.querySelectorAll('.sexta-msg-ai').length).toBeGreaterThan(antes));
    if (esperaCartoes !== undefined) await waitFor(() => expect(document.querySelectorAll('.sexta-criacao')).toHaveLength(esperaCartoes));
    return resultados;
}
const cartoes = () => [...document.querySelectorAll('.sexta-criacao')];
const mestre = () => useStore.setState({ isMestre: true, meuNome: 'Ana' });

describe('revisão de cartões na conversa', () => {
    beforeEach(mestre);

    it('ajuste num turno posterior: antigo "Substituída" sem detalhes; novo com v2 e "O que mudou"', async () => {
        montar();
        const [r1] = await turno([poder()], 1);
        await turno([poder({ dadosQtd: 6, substitui: r1.proposta })], 2);
        const [antigo, novo] = cartoes();
        expect(antigo.className).toContain('sexta-criacao-substituida');
        expect(antigo.textContent).toContain('Substituída por uma versão nova');
        expect(antigo.textContent).not.toContain('Um golpe'); // detalhes escondidos
        expect(within(antigo).queryByText('🛠️ Montar na ficha')).toBeNull();
        expect(novo.className).toContain('sexta-criacao-nova');
        expect(novo.querySelector('.sexta-criacao-versao').textContent).toBe('v2');
        expect(novo.textContent).toContain('O que mudou desde a v1');
        expect(novo.textContent).toContain('Dados: 4d8 → 6d8');
        expect(within(novo).getByText('🛠️ Montar na ficha')).toBeTruthy();
    });

    it('cartão sem revisão não mostra badge de versão nem "O que mudou"', async () => {
        montar();
        await turno([poder()], 1);
        expect(document.querySelector('.sexta-criacao-versao')).toBeNull();
        expect(cartoes()[0].textContent).not.toContain('O que mudou');
    });

    it('duas revisões do mesmo cartão antigo no mesmo turno: só um cartão novo (v3) além do antigo', async () => {
        montar();
        const [r1] = await turno([poder()], 1);
        await turno([poder({ dadosQtd: 5, substitui: r1.proposta }), poder({ dadosQtd: 7, substitui: r1.proposta })], 2);
        const [antigo, novo] = cartoes();
        expect(antigo.className).toContain('substituida');
        expect(novo.querySelector('.sexta-criacao-versao').textContent).toBe('v3');
        expect(novo.textContent).toContain('7d8');
    });

    it('substitui com outro alvo ou outro tipo: cartão novo normal e o antigo continua aberto', async () => {
        montar();
        const [r1] = await turno([poder()], 1);
        await turno([poder({ alvo: 'Bruno', substitui: r1.proposta }), ['propor_item', { nome: 'Espada', tipo: 'arma', substitui: r1.proposta }]], 3);
        const lista = cartoes();
        expect(lista[0].className).toContain('sexta-criacao-nova');
        expect(lista.slice(1).every(c => !c.querySelector('.sexta-criacao-versao'))).toBe(true);
        expect(lista.some(c => c.className.includes('substituida'))).toBe(false);
    });

    it('cartão antigo já aplicado não é substituído: o novo é normal', async () => {
        montar();
        const [r1] = await turno([poder()], 1);
        fireEvent.click(screen.getByText('🛠️ Montar na ficha'));
        await waitFor(() => expect(cartoes()[0].textContent).toContain('✅ Montada na ficha'), { timeout: 4000 });
        await turno([poder({ dadosQtd: 6, substitui: r1.proposta })], 2);
        const [antigo, novo] = cartoes();
        expect(antigo.textContent).toContain('✅ Montada na ficha');
        expect(novo.querySelector('.sexta-criacao-versao')).toBeNull();
    });
});

describe('Montar na ficha / Desfazer', () => {
    beforeEach(mestre);

    it('mostra "Montada na ficha · página › local" e o botão Desfazer', async () => {
        montar();
        await turno([poder()], 1);
        fireEvent.click(screen.getByText('🛠️ Montar na ficha'));
        await waitFor(() => expect(cartao().textContent).toContain('✅ Montada na ficha'), { timeout: 4000 });
        expect(cartao().textContent).toMatch(/Montada na ficha ·\s*\S+.*›/);
        expect(within(cartao()).getByText('↩️ Desfazer')).toBeTruthy();
    });

    it('movimento reduzido: grava na hora, sem animação "Montando"', async () => {
        window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
        try {
            montar();
            await turno([poder()], 1);
            fireEvent.click(screen.getByText('🛠️ Montar na ficha'));
            expect(cartao().className).not.toContain('sexta-criacao-montando');
            expect(cartao().textContent).not.toContain('Montando na ficha');
            await waitFor(() => expect(cartao().textContent).toContain('✅ Montada na ficha'), { timeout: 500 });
            expect(useStore.getState().minhaFicha.poderes).toHaveLength(1);
        } finally { delete window.matchMedia; }
    });

    it('sem reduced motion: durante a animação ainda não gravou', async () => {
        window.matchMedia = vi.fn().mockReturnValue({ matches: false });
        try {
            montar();
            await turno([poder()], 1);
            fireEvent.click(screen.getByText('🛠️ Montar na ficha'));
            expect(cartao().className).toContain('sexta-criacao-montando');
            expect(useStore.getState().minhaFicha.poderes).toHaveLength(0);
            await waitFor(() => expect(cartao().textContent).toContain('✅ Montada na ficha'), { timeout: 4000 });
        } finally { delete window.matchMedia; }
    });

    it('Desfazer pede confirmação (window.confirm) e remove da ficha', async () => {
        montar();
        await turno([poder()], 1);
        fireEvent.click(screen.getByText('🛠️ Montar na ficha'));
        await waitFor(() => expect(cartao().textContent).toContain('✅ Montada na ficha'), { timeout: 4000 });
        fireEvent.click(within(cartao()).getByText('↩️ Desfazer'));
        await waitFor(() => expect(within(cartao()).getByText('🛠️ Montar na ficha')).toBeTruthy());
        expect(window.confirm).toHaveBeenCalled();
        expect(window.confirm.mock.calls[0][0]).toContain('Golpe Solar');
        expect(useStore.getState().minhaFicha.poderes).toHaveLength(0);
        expect(cartao().className).toContain('sexta-criacao-nova');
    });

    it('Desfazer cancelado na confirmação: continua montada e na ficha', async () => {
        montar();
        await turno([poder()], 1);
        fireEvent.click(screen.getByText('🛠️ Montar na ficha'));
        await waitFor(() => expect(cartao().textContent).toContain('✅ Montada na ficha'), { timeout: 4000 });
        window.confirm.mockReturnValue(false);
        fireEvent.click(within(cartao()).getByText('↩️ Desfazer'));
        await waitFor(() => expect(window.confirm).toHaveBeenCalled());
        await new Promise(r => setTimeout(r, 30));
        expect(cartao().textContent).toContain('✅ Montada na ficha');
        expect(useStore.getState().minhaFicha.poderes).toHaveLength(1);
    });

    it('Desfazer com item já removido: cartão reabre e avisa que já não estava na ficha', async () => {
        montar();
        await turno([poder()], 1);
        fireEvent.click(screen.getByText('🛠️ Montar na ficha'));
        await waitFor(() => expect(cartao().textContent).toContain('✅ Montada na ficha'), { timeout: 4000 });
        act(() => useStore.setState({ minhaFicha: { ...useStore.getState().minhaFicha, poderes: [] } }));
        fireEvent.click(within(cartao()).getByText('↩️ Desfazer'));
        await waitFor(() => expect(within(cartao()).getByText('🛠️ Montar na ficha')).toBeTruthy());
        expect(window.alert).toHaveBeenCalledWith(expect.stringMatching(/já não estava na ficha/));
    });

    it('jogador (não Mestre) não vê Desfazer', async () => {
        montar();
        await turno([poder()], 1);
        fireEvent.click(screen.getByText('🛠️ Montar na ficha'));
        await waitFor(() => expect(cartao().textContent).toContain('✅ Montada na ficha'), { timeout: 4000 });
        act(() => useStore.setState({ isMestre: false }));
        expect(within(cartao()).queryByText('↩️ Desfazer')).toBeNull();
    });
});
