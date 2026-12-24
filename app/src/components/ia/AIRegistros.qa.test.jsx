import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, act, waitFor } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn(), onValue: vi.fn(), set: vi.fn(), get: vi.fn(), update: vi.fn(), runTransaction: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, database: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn(), listarModelosGemini: vi.fn() }));
vi.mock('../../services/sextaFeiraDados', () => ({
    LIMITE_MENSAGENS_CHAT_SALVAS: 60,
    carregarChat: vi.fn(), salvarChat: vi.fn(),
    carregarEventosFeedDesde: vi.fn(), carregarTranscricoesDesde: vi.fn(),
    memorizarFato: vi.fn(), apagarFato: vi.fn(),
    lerUltimoResumoEm: vi.fn(), gravarUltimoResumoEm: vi.fn(),
    chaveVersaoArco: vi.fn((f, c, a) => `${f}_${c}_${a}`),
    salvarVersaoArco: vi.fn(), listarVersoesArco: vi.fn(),
    guardarNaLixeira: vi.fn(), listarLixeira: vi.fn(), removerDaLixeira: vi.fn(),
}));
vi.mock('./GravadorGlobal', () => ({ LugarDoGravador: () => <div>PAINEL-GRAVADOR</div> }));
vi.mock('./AIArvoreGenealogica', () => ({ default: () => <div>PAINEL-ARVORE</div> }));

import * as Sub from './AISubComponents';
import { AIChat as AIChatNovo } from './AIChat';
import { AITierList, AILore, ABAS_CODEX, AIAreaCentral } from './AIRegistros';
import { AIConfig as AIConfigNovo } from './AIConfig';
import { AICapituladorHeader as CapNovo } from './AICapituladorHeader';
import * as Ctx from './AIFormContext';
import * as Local from './sextaFeiraChatLocal';
import { AIFormProvider, useAIForm } from './AIFormContext';
import { DialogosSextaProvider } from './DialogosSexta';
import useStore from '../../stores/useStore';
import * as dados from '../../services/sextaFeiraDados';

let probe;
function Sonda() { probe = useAIForm(); return null; }
const montar = (filho, { dialogos = false } = {}) => {
    const miolo = <AIFormProvider><Sonda />{filho}</AIFormProvider>;
    return render(dialogos ? <DialogosSextaProvider>{miolo}</DialogosSextaProvider> : miolo);
};

beforeEach(() => {
    localStorage.clear();
    Object.values(dados).forEach(f => { if (typeof f?.mockReset === 'function') f.mockReset(); });
    dados.chaveVersaoArco.mockImplementation((f, c, a) => `${f}_${c}_${a}`);
    dados.carregarChat.mockResolvedValue(null);
    dados.salvarChat.mockResolvedValue();
    dados.salvarVersaoArco.mockResolvedValue();
    dados.guardarNaLixeira.mockResolvedValue();
    dados.removerDaLixeira.mockResolvedValue();
    dados.listarVersoesArco.mockResolvedValue([]);
    dados.listarLixeira.mockResolvedValue([]);
    useStore.setState({
        meuNome: 'Ana', minhaFicha: {}, isMestre: true, mesaId: 'M1', registrosCompartilhados: true,
        sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, sextaFeiraMemoria: {}, personagens: {},
        loreCapitulosPresente: [
            { id: 1, titulo: 'Origens', tierList: [{ nome: 'Herói', avatar: 'a.png', rank: 'S' }, { nome: 'Vilão', avatar: '', rank: 'A' }], arcos: [{ id: 11, titulo: 'Despertar', texto: 'Texto um.' }] },
        ],
        loreCapitulosFuturo: [{ id: 100, titulo: 'Ecos', tierList: [], arcos: [{ id: 101, titulo: 'Fim', texto: 'Futuro.' }] }],
        loreCapituloAtivoId: 1, loreArcoAtivoIdPresente: 11, loreCapFuturoAtivoId: 100, loreArcoAtivoIdFuturo: 101,
    });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('reexports', () => {
    it('AISubComponents reexporta as mesmas referencias dos arquivos novos', () => {
        expect(Sub.AIChat).toBe(AIChatNovo);
        expect(Sub.AITierList).toBe(AITierList);
        expect(Sub.AILore).toBe(AILore);
        expect(Sub.ABAS_CODEX).toBe(ABAS_CODEX);
        expect(Sub.AIAreaCentral).toBe(AIAreaCentral);
        expect(Sub.AIConfig).toBe(AIConfigNovo);
        expect(Sub.AICapituladorHeader).toBe(CapNovo);
        expect(typeof Sub.AIHeader).toBe('function');
    });
    it('AIFormContext reexporta os valores de sextaFeiraChatLocal', () => {
        for (const k of ['PERIODOS_RESUMO', 'PREFERENCIAS_CHAT_PADRAO', 'baseRanks', 'extendedLetters', 'extendedRanks', 'TODOS_RANKS']) {
            expect(Ctx[k], k).toBeDefined();
            expect(Ctx[k], k).toBe(Local[k]);
        }
    });
});

describe('fora do provider', () => {
    it.each([
        ['AIHeader', Sub.AIHeader], ['AIChat', Sub.AIChat], ['AITierList', AITierList], ['AILore', AILore],
        ['AIAreaCentral', AIAreaCentral], ['AIConfig', Sub.AIConfig], ['AICapituladorHeader', Sub.AICapituladorHeader],
    ])('%s mostra o texto de reserva', (_n, Comp) => {
        render(<Comp />);
        expect(screen.getByText('AI provider não encontrado')).toBeTruthy();
    });
});

const tier = () => probe.capitulosPresente[0].tierList;

describe('AITierList', () => {
    it('editor: o x devolve ao banco por clique', () => {
        montar(<AITierList />);
        expect(screen.getByText(/Banco de Entidades/)).toBeTruthy();
        const xs = screen.getAllByRole('button', { name: 'Devolver ao Banco' });
        expect(xs).toHaveLength(2);
        fireEvent.click(xs[0]);
        expect(tier().map(p => p.nome).sort()).toEqual(['Vilão']);
        expect(screen.getAllByRole('button', { name: 'Devolver ao Banco' })).toHaveLength(1);
    });
    it('editor: Enter e Espaco no x tambem devolvem (teclado)', () => {
        montar(<AITierList />);
        fireEvent.keyDown(screen.getAllByRole('button', { name: 'Devolver ao Banco' })[0], { key: 'Enter' });
        expect(tier()).toHaveLength(1);
        fireEvent.keyDown(screen.getAllByRole('button', { name: 'Devolver ao Banco' })[0], { key: ' ' });
        expect(tier()).toHaveLength(0);
    });
    it('editor: outra tecla nao devolve', () => {
        montar(<AITierList />);
        fireEvent.keyDown(screen.getAllByRole('button', { name: 'Devolver ao Banco' })[0], { key: 'a' });
        expect(tier()).toHaveLength(2);
    });
    it('criar entidade manual coloca no rank C', () => {
        montar(<AITierList />);
        fireEvent.change(screen.getByPlaceholderText('Nome do Inimigo'), { target: { value: 'Novo' } });
        fireEvent.change(screen.getByPlaceholderText('URL da Foto (opcional)'), { target: { value: 'x.png' } });
        fireEvent.click(screen.getByText('+ CRIAR NOVO'));
        expect(tier().find(p => p.nome === 'Novo')?.rank).toBe('C');
    });
    it('nao editor (registros da mesa, jogador): sem x nem banco', () => {
        useStore.setState({ isMestre: false, registrosCompartilhados: true });
        montar(<AITierList />);
        expect(screen.queryByRole('button', { name: 'Devolver ao Banco' })).toBeNull();
        expect(screen.queryByText(/Banco de Entidades/)).toBeNull();
        expect(screen.getByText('Herói')).toBeTruthy();
    });
    it('foco Futuro renderiza sem quebrar', () => {
        montar(<AITierList />);
        act(() => probe.setLoreFoco('futuro'));
        expect(screen.getByText(/Ecos do Futuro/)).toBeTruthy();
    });
});

describe('AICapituladorHeader', () => {
    it('renderiza como editor em Registros e na Tier List e troca o foco', () => {
        montar(<CapNovo />);
        act(() => probe.setSubAba('lore'));
        expect(screen.getByText(/Registros Akáshicos/)).toBeTruthy();
        expect(screen.getByText(/Registros da mesa: o que você edita/)).toBeTruthy();
        expect(screen.getByText('➕ Novo Arco Aqui')).toBeTruthy();
        act(() => probe.setSubAba('tierlist'));
        expect(screen.getByText(/Níveis de Ameaça/)).toBeTruthy();
        expect(screen.queryByText('➕ Novo Arco Aqui')).toBeNull();
        fireEvent.click(screen.getByText('🚀 Futuro'));
        expect(probe.loreFoco).toBe('futuro');
        fireEvent.click(screen.getByText('⏳ Presente'));
        expect(probe.loreFoco).toBe('presente');
    });
    it('jogador: sem botoes de edicao, aviso de somente leitura e sem Futuro', () => {
        useStore.setState({ isMestre: false });
        montar(<CapNovo />);
        expect(screen.getByText(/somente o Mestre edita/)).toBeTruthy();
        expect(screen.queryByText('➕ Novo Capítulo')).toBeNull();
        expect(screen.queryByText('🚀 Futuro')).toBeNull();
    });
});

describe('AILore e modais', () => {
    it('Mestre com registros da mesa: abre e fecha Versoes (vazio)', async () => {
        montar(<AILore />);
        fireEvent.click(screen.getByText('🕘 Versões deste Arco'));
        await waitFor(() => expect(screen.getByText(/Ainda não há versões guardadas/)).toBeTruthy());
        fireEvent.click(screen.getByText('Fechar', { selector: 'button.sexta-modal-btn' }));
        expect(screen.queryByText(/Ainda não há versões/)).toBeNull();
    });
    it('Versoes com itens: lista, seleciona e mostra previa', async () => {
        dados.listarVersoesArco.mockResolvedValue([
            { id: 'v2', em: 2000, texto: 'Texto B', motivo: 'edição', autor: 'Ana' },
            { id: 'v1', em: 1000, texto: 'Texto A', motivo: 'restauração' },
        ]);
        montar(<AILore />);
        fireEvent.click(screen.getByText('🕘 Versões deste Arco'));
        await waitFor(() => expect(screen.getByText('Texto B', { selector: 'pre' })).toBeTruthy());
        fireEvent.click(screen.getByText(/restauração/));
        expect(screen.getByText('Texto A', { selector: 'pre' })).toBeTruthy();
    });
    it('Versoes: falha ao listar mostra erro', async () => {
        dados.listarVersoesArco.mockRejectedValue(new Error('x'));
        montar(<AILore />);
        fireEvent.click(screen.getByText('🕘 Versões deste Arco'));
        await waitFor(() => expect(screen.getByText(/Não foi possível carregar as versões/)).toBeTruthy());
    });
    it('Lixeira vazia, com item e com falha', async () => {
        montar(<AILore />);
        fireEvent.click(screen.getByText('♻️ Lixeira'));
        await waitFor(() => expect(screen.getByText('A Lixeira está vazia.')).toBeTruthy());
        fireEvent.click(screen.getByText('Fechar', { selector: 'button.sexta-modal-btn' }));
        cleanup();

        dados.listarLixeira.mockResolvedValue([
            { id: 'i1', tipo: 'capitulo', foco: 'futuro', em: 1000, autor: 'Ana', dados: { titulo: 'Velho' } },
            { id: 'i2', tipo: 'arco', foco: 'presente', em: 'x', dados: {} },
        ]);
        montar(<AILore />);
        fireEvent.click(screen.getByText('♻️ Lixeira'));
        await waitFor(() => expect(screen.getByText('Velho')).toBeTruthy());
        expect(screen.getByText('(sem título)')).toBeTruthy();
        expect(screen.getAllByText('↩️ Restaurar')).toHaveLength(2);
        cleanup();

        dados.listarLixeira.mockRejectedValue(new Error('x'));
        montar(<AILore />);
        fireEvent.click(screen.getByText('♻️ Lixeira'));
        await waitFor(() => expect(screen.getByText('A Lixeira está vazia.')).toBeTruthy());
    });
    it('Lixeira: restaurar item com dialogos', async () => {
        dados.listarLixeira.mockResolvedValue([{ id: 'i1', tipo: 'arco', foco: 'presente', em: 1000, dados: { id: 99, titulo: 'Velho' } }]);
        montar(<AILore />, { dialogos: true });
        fireEvent.click(screen.getByText('♻️ Lixeira'));
        await waitFor(() => expect(screen.getByText('Velho')).toBeTruthy());
        await act(async () => { fireEvent.click(screen.getByText('↩️ Restaurar')); });
        await act(async () => { await Promise.resolve(); });
    });
    it('jogador com registros da mesa: textarea somente leitura e sem ferramentas', () => {
        useStore.setState({ isMestre: false });
        montar(<AILore />);
        expect(screen.getByLabelText('Texto do Arco').readOnly).toBe(true);
        expect(screen.queryByText('♻️ Lixeira')).toBeNull();
    });
    it('busca nos Registros mostra resultados e vazio', () => {
        montar(<AILore />);
        const busca = screen.getByLabelText('Buscar nos Registros');
        fireEvent.change(busca, { target: { value: 'zzzz' } });
        expect(screen.getByText('Nada encontrado.')).toBeTruthy();
        fireEvent.change(busca, { target: { value: 'Texto' } });
        expect(screen.getByText(/1 resultado/)).toBeTruthy();
    });
});

describe('AIAreaCentral', () => {
    it('percorre chat, gravador, config, todas as abas do Codex e uma sub-aba desconhecida', () => {
        montar(<AIAreaCentral />);
        expect(screen.getByLabelText('Mensagem para a Sexta-Feira')).toBeTruthy();
        act(() => probe.setSubAba('gravador'));
        expect(screen.getByText('PAINEL-GRAVADOR')).toBeTruthy();
        act(() => probe.setSubAba('config'));
        expect(screen.getByText('⚙️ Configuração da Sexta-Feira')).toBeTruthy();
        for (const aba of ABAS_CODEX) {
            act(() => probe.setSubAba(aba.id));
            expect(screen.getByRole('tab', { name: aba.rotulo }).getAttribute('aria-selected')).toBe('true');
        }
        expect(screen.getByText('PAINEL-ARVORE')).toBeTruthy();
        act(() => probe.setSubAba('inexistente'));
        expect(screen.queryByRole('tablist', { name: 'Codex' })).toBeNull();
    });
});
