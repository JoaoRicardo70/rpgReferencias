import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import MarcadosPanel from './Marcados';
import useStore from '../../stores/useStore';
import { irParaPagina, paginaAnterior, paginaAtualDaFicha, proximaPagina } from './testeNavegacaoFicha';

// ---------------------------------------------------------------------------
// QA - Marcados.jsx: a pagina 8 (Combate) renderiza o CombateFichaPanel; a pagina inicial pode vir do
// pedido do store (fichaPaginaPedida, ex.: conjurar -> abrirFichaNaPagina(8,'ataque')); Proxima/Anterior vao ate 8.
// ---------------------------------------------------------------------------

vi.mock('../../stores/useStore');
vi.mock('./CombateFichaPanel', () => ({ default: () => <div data-testid="combate-ficha-mock">COMBATE-MOCK</div> }));
vi.mock('../../services/firebase-sync', () => ({
    uploadImagem: vi.fn(),
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarDivisorPoderMesa: vi.fn(),
}));

const STATUS_FISICOS = ['forca', 'destreza', 'inteligencia', 'sabedoria', 'energiaEsp', 'carisma', 'stamina', 'constituicao'];
const criarStat = (base) => ({ base, mBase: 1.0, mGeral: 1.0, mFormas: 1.0, mUnico: '1.0', mAbsoluto: 1.0, reducaoCusto: 0, regeneracao: 0 });

function fichaParaMarcados() {
    const ficha = {
        ascensaoBase: 1, vida: criarStat(100000000), mana: criarStat(1000000000), aura: criarStat(1000000000),
        chakra: criarStat(1000000000), corpo: criarStat(1000000000),
        divisores: {}, bio: {}, estetica: {}, labels: {}, poderes: [], inventario: [], seresSelados: [], ataquesElementais: [],
    };
    STATUS_FISICOS.forEach(s => { ficha[s] = criarStat(1000000); });
    return ficha;
}

function montar(extra = {}) {
    const minhaFicha = fichaParaMarcados();
    const mockState = {
        minhaFicha, updateFicha: vi.fn((cb) => cb(minhaFicha)), meuNome: 'Testador', importarDaAbaStatus: vi.fn(),
        itemEditandoId: null, setItemEditandoId: vi.fn(),
        efeitosTempArsenal: [], setEfeitosTempArsenal: vi.fn(),
        efeitosTempPassivosArsenal: [], setEfeitosTempPassivosArsenal: vi.fn(),
        ...extra,
    };
    useStore.mockImplementation((selector) => (selector ? selector(mockState) : mockState));
    return mockState;
}

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); window.confirm = vi.fn(() => true); });
afterEach(() => cleanup());


describe('MarcadosPanel - pagina 8 (Combate)', () => {
    it('o item VIII do Sumário chega na pagina 8, que renderiza o CombateFichaPanel', () => {
        montar();
        render(<MarcadosPanel />);
        expect(screen.queryByTestId('combate-ficha-mock')).toBeNull();
        irParaPagina(8);
        expect(paginaAtualDaFicha()).toBe(8);
        expect(screen.getByTestId('combate-ficha-mock')).toBeDefined();
    });

    it('na pagina 8 avancar nao passa de 8; voltar para a 7 some o painel de combate', () => {
        montar({ fichaPaginaPedida: { pagina: 8, capitulo: null } });
        render(<MarcadosPanel />);
        proximaPagina();
        expect(paginaAtualDaFicha()).toBe(8);
        paginaAnterior();
        expect(paginaAtualDaFicha()).toBe(7);
        expect(screen.queryByTestId('combate-ficha-mock')).toBeNull();
    });

    it('sem pedido no store a Ficha abre na pagina 1', () => {
        montar({ fichaPaginaPedida: null });
        render(<MarcadosPanel />);
        expect(paginaAtualDaFicha()).toBe(1);
    });

    it('estado inicial vem de fichaPaginaPedida (pagina 8 -> abre ja no Combate)', () => {
        montar({ fichaPaginaPedida: { pagina: 8, capitulo: 'ataque' } });
        render(<MarcadosPanel />);
        expect(paginaAtualDaFicha()).toBe(8);
        expect(screen.getByTestId('combate-ficha-mock')).toBeDefined();
    });

    it('fichaPaginaPedida com outra pagina valida (3) tambem e respeitada', () => {
        montar({ fichaPaginaPedida: { pagina: 3, capitulo: null } });
        render(<MarcadosPanel />);
        expect(paginaAtualDaFicha()).toBe(3);
    });

    it.each([0, 9, -1, 99])('pedido com pagina fora do intervalo (%s) e ignorado: abre na pagina 1', (pagina) => {
        montar({ fichaPaginaPedida: { pagina, capitulo: null } });
        render(<MarcadosPanel />);
        expect(paginaAtualDaFicha()).toBe(1);
    });

    it('um pedido que chega DEPOIS da montagem tambem leva a pagina pedida', () => {
        const mockState = montar({ fichaPaginaPedida: null });
        const { rerender } = render(<MarcadosPanel />);
        expect(paginaAtualDaFicha()).toBe(1);
        mockState.fichaPaginaPedida = { pagina: 8, capitulo: 'defesa' };
        rerender(<MarcadosPanel />);
        expect(paginaAtualDaFicha()).toBe(8);
        expect(screen.getByTestId('combate-ficha-mock')).toBeDefined();
    });
});
