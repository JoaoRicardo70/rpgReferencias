import { render, screen, fireEvent, cleanup, act, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import MarcadosPanel from './Marcados';
import AparenciaFicha from './AparenciaFicha';
import useStore from '../../stores/useStore';
import { PAGINAS_FICHA } from '../../core/navegacao';
import { irParaPagina, paginaAtualDaFicha, proximaPagina, paginaAnterior } from './testeNavegacaoFicha';

vi.mock('../../stores/useStore');
vi.mock('../shared/useVidaFalsa', () => ({ default: vi.fn(() => null) }));
vi.mock('../../services/firebase-sync', () => ({
    uploadImagem: vi.fn(),
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarDivisorPoderMesa: vi.fn(() => Promise.resolve(true)),
}));
vi.mock('./RelicarioPanel', () => ({ default: () => null }));
vi.mock('./ClassificacaoPanel', () => ({ default: () => null }));
vi.mock('./PactosPanel', () => ({ default: () => null }));
vi.mock('./CombateFichaPanel', () => ({ default: () => null }));
vi.mock('./AjustesPanel', () => ({ default: () => null }));

function montar() {
    const v = { base: 100000000 };
    const ficha = { mana: v, aura: v, chakra: v, corpo: v, vida: v, divisores: {}, bio: { classe: '' }, estetica: {}, labels: {}, avatar: {} };
    const state = {
        minhaFicha: ficha, updateFicha: vi.fn((cb) => cb(ficha)), meuNome: 'Testador', importarDaAbaStatus: vi.fn(), isMestre: false,
        personagens: {}, divisorPoderMesa: 1, setDivisorPoderMesa: vi.fn(), efeitosTempArsenal: [], efeitosTempPassivosArsenal: [],
    };
    useStore.mockImplementation((s) => (s ? s(state) : state));
    useStore.getState = vi.fn(() => state);
    return render(<MarcadosPanel />);
}
const aparencia = () => screen.getByRole('region', { name: 'Aparência' });
const abrirAparencia = () => fireEvent.click(within(aparencia()).getByRole('button', { name: /Aparência/ }));

beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); localStorage.clear(); document.body.className = 'theme-cyber'; });
afterEach(() => { cleanup(); vi.useRealTimers(); document.body.className = ''; });

describe.each(['theme-cyber', '', 'theme-inexistente'])('Ficha no tema "%s"', (tema) => {
    beforeEach(() => { document.body.className = tema; });
    it('usa o layout do tema com Sumário de 8 páginas e três colunas', () => {
        const { container } = montar();
        expect([...container.querySelector('.grim-ficha-layout.ficha-layout-tema').children].map(e => e.className))
            .toEqual(['grim-ficha-esquerda', 'grim-ficha-centro', 'grim-ficha-lado']);
        expect(within(screen.getByRole('navigation', { name: 'Sumário da ficha' })).getAllByRole('button')).toHaveLength(8);
        expect(screen.queryByText(/Próxima ⮞|⮜ Anterior/)).toBeNull();
    });
});

describe('Sumário fora do Grimório', () => {
    it('percorre as 8 páginas, com número de página e aria-current', () => {
        const { container } = montar();
        PAGINAS_FICHA.forEach((p, i) => {
            irParaPagina(i + 1);
            expect(paginaAtualDaFicha()).toBe(i + 1);
            expect(container.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
            expect(container.querySelector('.grim-numero-pagina').textContent).toBe(`— ${p.numeral} —`);
        });
    });
    it('os auxiliares de teste param nos limites e recusam página inexistente', () => {
        montar();
        paginaAnterior();
        expect(paginaAtualDaFicha()).toBe(1);
        irParaPagina(8); proximaPagina();
        expect(paginaAtualDaFicha()).toBe(8);
        expect(() => irParaPagina(9)).toThrow();
    });
});

describe('Aparência fora do Grimório', () => {
    it('recolhida e aberta não mostra cores do livro', () => {
        montar();
        expect(aparencia().querySelectorAll('.grim-aparencia-amostras > span')).toHaveLength(2);
        abrirAparencia();
        expect(aparencia().querySelector('.grim-paleta')).toBeNull();
        expect(within(aparencia()).getByRole('group', { name: 'Cores das barras' })).toBeTruthy();
    });
    it('trocar para o Grimório com o painel aberto mostra as cores do livro, e a volta esconde', async () => {
        montar();
        abrirAparencia();
        await act(async () => { document.body.className = 'theme-grimorio'; });
        expect(aparencia().querySelectorAll('.grim-aparencia-amostras > span')).toHaveLength(4);
        expect(aparencia().querySelector('.grim-paleta')).toBeTruthy();
        await act(async () => { document.body.className = 'theme-cyber'; });
        expect(aparencia().querySelector('.grim-paleta')).toBeNull();
    });
    it('AparenciaFicha: comPaletas é true por padrão', () => {
        render(<AparenciaFicha onCarta={() => {}} onBarras={() => {}} />);
        expect(aparencia().querySelectorAll('.grim-aparencia-amostras > span')).toHaveLength(4);
    });
    it('o modal Estilo não tem os editores e aponta para o painel Aparência', () => {
        const { container } = montar();
        fireEvent.click(screen.getByText('🎨 Estilo'));
        const modal = container.querySelector('.ficha-modal-estilo');
        expect(modal.querySelector('[role="group"][aria-label="Cores das barras"]')).toBeNull();
        expect(modal.querySelector('.ficha-modal-dica').textContent).toContain('painel Aparência');
    });
});
