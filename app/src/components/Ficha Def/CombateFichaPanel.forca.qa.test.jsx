import React from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import CombateFichaPanel from './CombateFichaPanel';
import useStore from '../../stores/useStore';

vi.mock('../combate/TestesPanel', () => ({ default: () => <div>TESTES</div> }));
vi.mock('../combate/AcertoPanel', () => ({ default: () => <div>ACERTO</div> }));
vi.mock('../combate/AtaquePanel', () => ({ default: () => <div>ATAQUE</div> }));
vi.mock('../combate/DefesaPanel', () => ({ default: () => <div>DEFESA</div> }));
vi.mock('../combos/CombosPanel', () => ({ default: () => <div>COMBOS</div> }));
vi.mock('../feed/FeedCombate', () => ({ default: () => <div>FEED</div> }));
vi.mock('../forca/ForcaPainel', () => ({ default: ({ modo }) => <div data-testid="painel-forca">{modo}</div> }));
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(), iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(), enviarParaFeed: vi.fn(),
}));

const comAcesso = { forcaConexao: { acesso: true } };
const aba = () => screen.queryByRole('tab', { name: /Força/ });
const montar = (minhaFicha, extra = {}) => {
    useStore.setState({ minhaFicha, meuNome: 'Heroi', personagens: {}, isMestre: false, fichaPaginaPedida: null, ...extra });
    return render(<CombateFichaPanel />);
};
beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); useStore.setState({ isMestre: false, fichaPaginaPedida: null }); });

describe('QA CombateFichaPanel - aba Força', () => {
    it('jogador sem acesso não tem a aba', () => {
        montar({ vida: { base: 1 } });
        expect(aba()).toBeNull();
        expect(screen.getAllByRole('tab')).toHaveLength(5);
    });
    it('com acesso: aba no fim, abre em modo combate, FOLHEAR chega nela', () => {
        montar(comAcesso);
        expect(screen.getAllByRole('tab')).toHaveLength(6);
        fireEvent.click(aba());
        expect(screen.getByTestId('painel-forca').textContent).toBe('combate');
        expect(screen.getByText(/FOLHEAR ⮞/).disabled).toBe(true);
        fireEvent.click(screen.getByText(/⮜ FOLHEAR/));
        expect(screen.getByText('COMBOS')).toBeTruthy();
    });
    it('Mestre vê a aba mesmo sem acesso na ficha', () => {
        montar({}, { isMestre: true });
        expect(aba()).toBeTruthy();
    });
    it('pedido de capítulo "forca" abre direto', () => {
        montar(comAcesso, { fichaPaginaPedida: { pagina: 8, capitulo: 'forca' } });
        expect(screen.getByTestId('painel-forca')).toBeTruthy();
    });
    it('pedido "forca" sem acesso não mostra o painel da Força', () => {
        montar({}, { fichaPaginaPedida: { pagina: 8, capitulo: 'forca' } });
        expect(screen.queryByTestId('painel-forca')).toBeNull();
    });
    // Achado: o estado "capitulo" continua 'forca' depois que o acesso some -> cai em Testes sem nenhuma aba marcada.
    it('perder o acesso com a aba aberta deixa alguma aba marcada', () => {
        montar(comAcesso);
        fireEvent.click(aba());
        act(() => { useStore.setState({ minhaFicha: { forcaConexao: { acesso: false } } }); });
        expect(screen.queryByTestId('painel-forca')).toBeNull();
        expect(screen.getAllByRole('tab').filter(t => t.getAttribute('aria-selected') === 'true')).toHaveLength(1);
    });
});
