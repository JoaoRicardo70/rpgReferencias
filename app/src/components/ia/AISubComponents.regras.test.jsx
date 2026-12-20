import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';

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
    [chamarGemini, dados.enviarPendente, dados.anexarNaFicha, dados.reivindicarPendente, dados.registrarDecisao].forEach(m => m.mockReset());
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

const HAB = ['propor_habilidade', { nome: 'Golpe Solar', descricao: 'Um golpe radiante', categoria: 'poder', dadosQtd: 2, dadosFaces: 6, custoPercentual: 0, vertente: 'Bizarra', efeitos: [{ nome: 'Brilho', atributo: 'forca', propriedade: 'mgeral', valor: 3 }], efeitosPassivos: [{ nome: 'Aura', atributo: 'evasiva', propriedade: 'base', valor: 5 }] }];


const COM_REGRAS = ['propor_habilidade', { nome: 'Golpe Solar', categoria: 'poder', dadosQtd: 2, dadosFaces: 6, notasIA: '- Só funciona de dia\n- Dobra no eclipse' }];
const regrasBloco = () => document.querySelector('.sexta-criacao-regras');

describe('CartaoProposta - regras ainda so em texto', () => {
    it('mostra uma linha por regra, com Encaixar e remover', async () => {
        montar();
        await enviar([COM_REGRAS]);
        const b = regrasBloco();
        expect(b).not.toBeNull();
        expect(b.textContent).toContain('Ainda só em texto');
        const textos = [...b.querySelectorAll('.sexta-criacao-regra-texto')].map(e => e.textContent);
        expect(textos).toEqual(['Só funciona de dia', 'Dobra no eclipse']);
        expect(within(b).getAllByText(/Encaixar/)).toHaveLength(2);
        expect(within(b).getAllByText('✕')).toHaveLength(2);
    });
    it('sem notasIA: bloco nao aparece', async () => {
        montar();
        await enviar([['propor_habilidade', { nome: 'Simples', categoria: 'poder' }]]);
        expect(regrasBloco()).toBeNull();
    });
    it('✕ remove so aquela linha e some quando acabam', async () => {
        montar();
        await enviar([COM_REGRAS]);
        fireEvent.click(screen.getByLabelText('Tirar a regra: Só funciona de dia'));
        await waitFor(() => expect(regrasBloco().textContent).not.toContain('Só funciona de dia'));
        expect(regrasBloco().textContent).toContain('Dobra no eclipse');
        fireEvent.click(screen.getByLabelText('Tirar a regra: Dobra no eclipse'));
        await waitFor(() => expect(regrasBloco()).toBeNull());
    });
    it('Encaixar envia o pedido para a Sexta-Feira citando cartao, nome e regra', async () => {
        montar();
        await enviar([COM_REGRAS]);
        chamarGemini.mockReset();
        chamarGemini.mockResolvedValue('Ok.');
        fireEvent.click(within(regrasBloco()).getAllByText(/Encaixar/)[0]);
        await waitFor(() => expect(chamarGemini).toHaveBeenCalledTimes(1));
        const chamada = JSON.stringify(chamarGemini.mock.calls[0][0]);
        expect(chamada).toContain('Só funciona de dia');
        expect(chamada).toContain('Golpe Solar');
        expect(chamada).toContain('MESMO cartão');
        expect(chamada).toMatch(/substitui = prop_/);
    });
    it('cartao que nao esta nova (descartada): bloco escondido', async () => {
        montar();
        await enviar([COM_REGRAS]);
        fireEvent.click(screen.getByText(/Descartar/));
        await waitFor(() => expect(cartao().className).toContain('sexta-criacao-descartada'));
        expect(regrasBloco()).toBeNull();
    });
    it('cartao enviado para aprovacao: bloco escondido', async () => {
        montar();
        await enviar([COM_REGRAS]);
        fireEvent.click(within(cartao()).getByText(/Aplicar|Montar|Adicionar|Enviar/));
        await waitFor(() => expect(cartao().className).not.toContain('sexta-criacao-nova'));
        expect(regrasBloco()).toBeNull();
    });
});
