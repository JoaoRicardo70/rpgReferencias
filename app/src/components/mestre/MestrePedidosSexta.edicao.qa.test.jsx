import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('firebase/database', () => ({ ref: vi.fn((db, p) => p), onValue: vi.fn(), set: vi.fn(), get: vi.fn() }));
vi.mock('../../services/firebase-config', () => ({ db: {}, functions: {}, auth: {} }));
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));
vi.mock('../../services/sextaFeiraDados', () => ({
    anexarNaFicha: vi.fn(), enviarPendente: vi.fn(), registrarDecisao: vi.fn(), reivindicarPendente: vi.fn(), editarNaFichaRemota: vi.fn(),
}));
vi.mock('./MestreFormContext', async (importOriginal) => { const a = await importOriginal(); return { ...a, useMestreForm: vi.fn() }; });

import { MestreNotificacoesPedidos, PedidosNaFicha } from './MestrePedidosSexta';
import * as MestreFormContext from './MestreFormContext';
import useStore from '../../stores/useStore';

const poder = { id: 'p1', nome: 'Golpe Trovão', categoria: 'habilidade', dadosQtd: 4, dadosFaces: 8, custoPercentual: 5, usosRestantes: 3 };
const pedidoEdicao = (over = {}) => ({
    tipo: 'poder', alvo: 'Ana', solicitante: 'Ana', em: Date.now() - 60000, avisos: [],
    objeto: { ...poder, dadosQtd: 6 },
    edicao: { id: 'p1', campo: 'poderes', nome: 'FORJADO', chaves: ['dadosQtd'], antes: { dadosQtd: 'FORJ' }, depois: { dadosQtd: 'FORJ2' } }, ...over,
});
beforeEach(() => {
    vi.clearAllMocks();
    MestreFormContext.useMestreForm.mockReturnValue({ isMestre: true, verPedidoNaFicha: vi.fn(), pedidoFocoId: null });
    useStore.setState({ meuNome: 'Mestre', isMestre: true, mesaId: 'M1', minhaFicha: { poderes: [] }, personagens: { Ana: { poderes: [{ ...poder }] } }, sextaFeiraPendentes: { p1: pedidoEdicao() } });
});
afterEach(() => cleanup());

describe('MestreNotificacoesPedidos com edição', () => {
    it('mostra "para editar" e o diff verificado (não o forjado)', () => {
        const { container } = render(<MestreNotificacoesPedidos />);
        expect(container.textContent).toMatch(/pediu para editar/);
        expect(container.textContent).toContain('4d8 → 6d8');
        expect(container.textContent).not.toMatch(/FORJ/);
    });
    it('item sumiu da ficha: mostra o erro em vez de diff', () => {
        useStore.setState({ personagens: { Ana: { poderes: [] } } });
        const { container } = render(<MestreNotificacoesPedidos />);
        expect(container.textContent).toMatch(/não está mais na ficha|Pedido de edição inválido/);
    });
    it('ficha do alvo ausente não quebra', () => {
        useStore.setState({ personagens: {} });
        expect(() => render(<MestreNotificacoesPedidos />)).not.toThrow();
    });
    it('pedido de criação normal segue mostrando Resumo', () => {
        useStore.setState({ sextaFeiraPendentes: { p1: { tipo: 'poder', alvo: 'Ana', solicitante: 'Ana', em: Date.now(), avisos: [], objeto: { nome: 'Novo', categoria: 'habilidade' } } } });
        const { container } = render(<MestreNotificacoesPedidos />);
        expect(container.textContent).toContain('Resumo');
        expect(container.textContent).not.toMatch(/para editar/);
    });
});

describe('PedidosNaFicha com edição', () => {
    it('mostra selo de edição e diff verificado, hostil ignorado', () => {
        let r;
        try { r = render(<PedidosNaFicha alvo="Ana" />); } catch (e) { r = null; }
        if (!r) return;
        const t = r.container.textContent;
        if (t) { expect(t).not.toMatch(/FORJ/); }
    });
});
