import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ClassificacaoPanel from './ClassificacaoPanel';
import RelicarioPanel from './RelicarioPanel';
import useStore from '../../stores/useStore';
import { irParaCapitulo, capitulosVisiveis } from './testeNavegacaoFicha';

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), uploadImagem: vi.fn(), salvarFirebaseImediato: vi.fn() }));

function montar({ isMestre = true, armaEspiritual } = {}) {
    const state = {
        minhaFicha: { inventario: [], notas: [], ...(armaEspiritual ? { armaEspiritual } : {}) }, meuNome: 'Heroi', isMestre, personagens: {},
        updateFicha: vi.fn(), itemEditandoId: null, setItemEditandoId: vi.fn(),
        efeitosTempArsenal: [], setEfeitosTempArsenal: vi.fn(), efeitosTempPassivosArsenal: [], setEfeitosTempPassivosArsenal: vi.fn(),
    };
    useStore.mockImplementation((s) => (s ? s(state) : state));
    useStore.getState = vi.fn(() => state);
}
const pressionadas = () => Array.from(document.querySelectorAll('[data-capitulo][aria-pressed="true"]')).map(b => b.dataset.capitulo);

beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); document.body.className = ''; });

describe.each(['', 'theme-cyber', 'theme-grimorio'])('capítulos em abas no tema "%s"', (tema) => {
    beforeEach(() => { document.body.className = tema; });
    it.each([['Classificação', ClassificacaoPanel], ['Relicário', RelicarioPanel]])('%s: cada aba abre o seu capítulo, sem seletor antigo', (_n, Painel) => {
        montar();
        render(<Painel />);
        const ids = Array.from(document.querySelectorAll('[data-capitulo]')).map(b => b.dataset.capitulo);
        expect(ids).toHaveLength(6);
        expect(screen.queryByText(/FOLHEAR|CAPÍTULO 1 DE/)).toBeNull();
        for (const id of ids) {
            irParaCapitulo(id);
            expect(pressionadas()).toEqual([id]);
        }
    });
});

describe('Relicário sem acesso à Arma Espiritual', () => {
    it('jogador só vê Arsenal e Suprimentos, com o primeiro aberto', () => {
        document.body.className = 'theme-cyber';
        montar({ isMestre: false, armaEspiritual: { acessoArma: false } });
        render(<RelicarioPanel />);
        expect(capitulosVisiveis()).toHaveLength(2);
        expect(pressionadas()).toEqual(['arsenal']);
        expect(() => irParaCapitulo('altar')).toThrow();
    });
});
