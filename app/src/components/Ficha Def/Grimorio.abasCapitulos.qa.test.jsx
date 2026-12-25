import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ClassificacaoPanel from './ClassificacaoPanel';
import RelicarioPanel from './RelicarioPanel';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));

function montarStore(isMestre = true) {
    const ficha = { inventario: [], notas: [], combate: {}, armaEspiritual: { nome: '', passivas: [], runas: [], formas: [], formasVerdadeiras: [] } };
    const state = {
        minhaFicha: ficha, meuNome: 'Heroi', isMestre, updateFicha: vi.fn((cb) => cb(ficha)),
        itemEditandoId: null, setItemEditandoId: vi.fn(),
        efeitosTempArsenal: [], setEfeitosTempArsenal: vi.fn(),
        efeitosTempPassivosArsenal: [], setEfeitosTempPassivosArsenal: vi.fn(),
    };
    useStore.mockImplementation((s) => (s ? s(state) : state));
}
const pressionada = () => screen.getByRole('group', { name: /Capítulos/ }).querySelector('[aria-pressed="true"]').textContent;

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => { cleanup(); document.body.className = ''; localStorage.removeItem('rpgRelicarioParte'); });

describe.each([
    ['Classificação', ClassificacaoPanel, 'Capítulos da Classificação', 'Hierarquia da Alma', 'Matriz Utilitária', 6],
    ['Relicário', RelicarioPanel, 'Capítulos: Arma Espiritual', 'Altar da Relíquia', 'Formas Verdadeiras', 4],
])('%s no Grimório', (_n, Painel, rotulo, primeiro, ultimo, total) => {
    it('fora do Grimório também há abas (no lugar de folhear)', () => {
        document.body.className = 'theme-cyber';
        montarStore();
        render(<Painel />);
        expect(screen.getByRole('group', { name: rotulo }).querySelectorAll('button')).toHaveLength(total);
        expect(screen.queryByText(/FOLHEAR/)).toBeNull();
    });
    it('mostra abas e troca de capítulo com um clique', () => {
        document.body.className = 'theme-grimorio';
        montarStore();
        render(<Painel />);
        expect(screen.getByRole('group', { name: rotulo }).querySelectorAll('button')).toHaveLength(total);
        expect(pressionada()).toContain(primeiro);
        fireEvent.click(screen.getByRole('button', { name: ultimo }));
        expect(pressionada()).toContain(ultimo);
        // A aba ativa já mostra o capítulo: sem "Capítulo N" repetido embaixo.
        expect(screen.queryByText(`Capítulo ${total}`)).toBeNull();
    });
    it('trocar o tema com o painel aberto mantém o capítulo', async () => {
        document.body.className = 'theme-grimorio';
        montarStore();
        render(<Painel />);
        fireEvent.click(screen.getByRole('button', { name: ultimo }));
        await act(async () => { document.body.className = 'theme-cyber'; });
        expect(pressionada()).toContain(ultimo);
        await act(async () => { document.body.className = 'theme-grimorio'; });
        expect(pressionada()).toContain(ultimo);
    });
});

describe('Relicário no Grimório sem acesso à Arma Espiritual', () => {
    it('jogador só vê as abas liberadas', () => {
        document.body.className = 'theme-grimorio';
        montarStore(false);
        render(<RelicarioPanel />);
        // Sem selos: nem a escolha de partes aparece, só os capítulos do Arsenal & Suprimentos.
        expect(screen.queryByRole('group', { name: 'Partes do Relicário' })).toBeNull();
        expect(screen.getByRole('group', { name: 'Capítulos: Arsenal & Suprimentos' }).querySelectorAll('button')).toHaveLength(2);
        expect(pressionada()).toContain('Arsenal Místico');
    });
});
