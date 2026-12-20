import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';

vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('pdfjs-dist', () => ({ GlobalWorkerOptions: {}, version: '0', getDocument: vi.fn() }));
vi.mock('../../services/sextaFeiraIA', () => ({ chamarGemini: vi.fn(), traduzirErroGemini: vi.fn(), listarModelosGemini: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));
vi.mock('../../services/sextaFeiraDados', () => ({
    LIMITE_MENSAGENS_CHAT_SALVAS: 60, carregarChat: vi.fn(), salvarChat: vi.fn(), carregarEventosFeedDesde: vi.fn(), carregarTranscricoesDesde: vi.fn(),
    memorizarFato: vi.fn(), apagarFato: vi.fn(), lerUltimoResumoEm: vi.fn(), gravarUltimoResumoEm: vi.fn(),
    anexarNaFicha: vi.fn(), enviarPendente: vi.fn(), registrarDecisao: vi.fn(), reivindicarPendente: vi.fn(), editarNaFichaRemota: vi.fn(),
}));

import MudancasDaEdicao, { EdicaoDoPedido } from './MudancasDaEdicao';
import { AIChat } from './AISubComponents';
import { AIFormProvider } from './AIFormContext';
import useStore from '../../stores/useStore';
import * as dados from '../../services/sextaFeiraDados';
import { chamarGemini } from '../../services/sextaFeiraIA';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('MudancasDaEdicao', () => {
    it('mostra título com nome e linhas do diff', () => {
        const { container } = render(<MudancasDaEdicao edicao={{ nome: 'Golpe', antes: { dadosQtd: 4, dadosFaces: 8 }, depois: { dadosQtd: 6, dadosFaces: 8 } }} />);
        expect(container.textContent).toContain('O que muda em "Golpe"');
        expect(container.querySelectorAll('li')).toHaveLength(1);
        expect(container.textContent).toContain('4d8 → 6d8');
    });
    it('sem nome/edicao não quebra', () => {
        const { container } = render(<MudancasDaEdicao edicao={null} />);
        expect(container.textContent).toContain('"item"');
        expect(container.querySelectorAll('li')).toHaveLength(0);
    });
    it('EdicaoDoPedido: erro mostra aviso, sem erro mostra diff', () => {
        const { container, rerender } = render(<EdicaoDoPedido verificada={{ erro: 'Item sumiu.' }} />);
        expect(container.textContent).toMatch(/Item sumiu\. Recuse o pedido/);
        rerender(<EdicaoDoPedido verificada={null} />);
        expect(container.textContent).toMatch(/Pedido de edição inválido/);
        rerender(<EdicaoDoPedido verificada={{ nome: 'G', antes: { nome: 'A' }, depois: { nome: 'B' } }} />);
        expect(container.textContent).toContain('O que muda em "G"');
    });
    it('texto com HTML é escapado', () => {
        const { container } = render(<MudancasDaEdicao edicao={{ nome: '<img src=x onerror=1>', antes: {}, depois: {} }} />);
        expect(container.querySelector('img')).toBeNull();
    });
});

describe('CartaoProposta de edição', () => {
    const poder = { id: 'p1', nome: 'Golpe Solar', categoria: 'habilidade', dadosQtd: 4, dadosFaces: 8, custoPercentual: 10 };
    const fichaBase = (over = {}) => ({
        bio: { raca: 'Humano', classe: 'Guerreiro' }, vida: { base: 5e6, atual: 5e6 }, mana: { base: 5e7, atual: 5e7 }, aura: { base: 5e7, atual: 5e7 },
        chakra: { base: 5e7, atual: 5e7 }, corpo: { base: 5e7, atual: 5e7 }, forca: { base: 1e6 }, poderes: [], inventario: [], passivas: [], seresSelados: [], ataquesElementais: [], combate: {}, supressaoPoder: 100, ...over,
    });
    beforeEach(() => {
        localStorage.clear(); vi.clearAllMocks();
        dados.carregarChat.mockResolvedValue(null); dados.salvarChat.mockResolvedValue();
        dados.carregarEventosFeedDesde.mockResolvedValue([]); dados.carregarTranscricoesDesde.mockResolvedValue([]);
        dados.enviarPendente.mockResolvedValue({}); dados.registrarDecisao.mockResolvedValue();
        window.matchMedia = undefined;
        vi.spyOn(window, 'alert').mockImplementation(() => {}); vi.spyOn(window, 'confirm').mockReturnValue(true);
        useStore.setState({
            meuNome: 'Mestre', isMestre: true, mesaId: 'M1', minhaFicha: fichaBase({ poderes: [{ ...poder }] }), registrosCompartilhados: false,
            sextaFeiraConfig: { chaveGemini: 'K', modelo: 'm' }, sextaFeiraMemoria: {}, sextaFeiraPendentes: {}, sextaFeiraDecisoes: {}, personagens: {},
            resumoTurnoMapa: null, cenario: null, loreCapitulosPresente: [{ id: 1, titulo: 'C', tierList: [], arcos: [{ id: 11, titulo: 'A', texto: 't' }] }], loreCapitulosFuturo: [],
            loreCapituloAtivoId: 1, loreArcoAtivoIdPresente: 11, loreCapFuturoAtivoId: null, loreArcoAtivoIdFuturo: null,
        });
    });
    async function enviar() {
        chamarGemini.mockImplementation(async ({ ferramentas }) => { await ferramentas.executar('propor_habilidade', { editar: 'Golpe Solar', dadosQtd: 6 }); return 'Preparei.'; });
        render(<AIFormProvider><AIChat /></AIFormProvider>);
        fireEvent.change(screen.getByLabelText('Mensagem para a Sexta-Feira'), { target: { value: 'edita' } });
        fireEvent.click(screen.getByText('ENVIAR'));
        await waitFor(() => expect(document.querySelector('.sexta-criacao')).not.toBeNull());
    }
    it('Mestre: mostra diff, botão Aplicar edição; aplicar => Editado na ficha + Desfazer', async () => {
        await enviar();
        const c = document.querySelector('.sexta-criacao');
        expect(c.textContent).toContain('✏️ Edição');
        expect(c.textContent).toContain('4d8 → 6d8');
        expect(c.textContent).not.toContain('Montar na ficha');
        fireEvent.click(screen.getByText('✏️ Aplicar edição'));
        await waitFor(() => expect(document.querySelector('.sexta-criacao').textContent).toContain('✅ Editado na ficha'), { timeout: 4000 });
        expect(screen.getByText('↩️ Desfazer')).toBeDefined();
        expect(useStore.getState().minhaFicha.poderes[0].dadosQtd).toBe(6);
    });
    it('Jogador: botão de enviar, sem Aplicar edição', async () => {
        useStore.setState({ isMestre: false, meuNome: 'Ana' });
        await enviar();
        expect(screen.queryByText('✏️ Aplicar edição')).toBeNull();
        expect(screen.getByText(/Enviar para aprovação/)).toBeDefined();
    });
});
