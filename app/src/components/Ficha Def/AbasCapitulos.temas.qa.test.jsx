import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ClassificacaoPanel from './ClassificacaoPanel';
import RelicarioPanel from './RelicarioPanel';
import useStore from '../../stores/useStore';
import { irParaCapitulo, capitulosVisiveis, partesVisiveis } from './testeNavegacaoFicha';

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), uploadImagem: vi.fn(), salvarFirebaseImediato: vi.fn() }));

function montar({ isMestre = true, armaEspiritual, extra = {} } = {}) {
    const state = {
        minhaFicha: { inventario: [], notas: [], ...(armaEspiritual ? { armaEspiritual } : {}), ...extra }, meuNome: 'Heroi', isMestre, personagens: {},
        updateFicha: vi.fn(), itemEditandoId: null, setItemEditandoId: vi.fn(),
        efeitosTempArsenal: [], setEfeitosTempArsenal: vi.fn(), efeitosTempPassivosArsenal: [], setEfeitosTempPassivosArsenal: vi.fn(),
    };
    useStore.mockImplementation((s) => (s ? s(state) : state));
    useStore.getState = vi.fn(() => state);
}
const pressionadas = () => Array.from(document.querySelectorAll('[data-capitulo][aria-pressed="true"]')).map(b => b.dataset.capitulo);

beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); document.body.className = ''; localStorage.removeItem('rpgRelicarioParte'); });

describe.each(['', 'theme-cyber', 'theme-grimorio'])('capítulos em abas no tema "%s"', (tema) => {
    beforeEach(() => { document.body.className = tema; });
    it('Relicário: três partes e cada capítulo abre na sua parte, sem seletor antigo', () => {
        montar();
        render(<RelicarioPanel />);
        expect(partesVisiveis()).toEqual(['arma', 'fantasma', 'arsenal']);
        expect(screen.queryByText(/FOLHEAR|CAPÍTULO 1 DE/)).toBeNull();
        const parteAtiva = () => document.querySelector('[data-parte][aria-pressed="true"]').dataset.parte;
        // O Fantasma Nobre tem os mesmos capítulos da Arma Espiritual (ids fn-*), cada parte com a sua relíquia.
        for (const [id, parte] of [['altar', 'arma'], ['passivas', 'arma'], ['formas', 'arma'], ['verdadeiras', 'arma'],
            ['fn-altar', 'fantasma'], ['fn-passivas', 'fantasma'], ['fn-formas', 'fantasma'], ['fn-verdadeiras', 'fantasma'],
            ['arsenal', 'arsenal'], ['suprimentos', 'arsenal']]) {
            irParaCapitulo(id);
            expect(parteAtiva()).toBe(parte);
            expect(pressionadas()).toEqual([id]);
        }
    });
    it('Classificação: quatro partes e cada capítulo abre na sua parte, sem seletor antigo', () => {
        // Cada capítulo só aparece para quem corresponde: Vertentes nas partes, Leis e Cópias em uso e Realidade marcada vão para o Comum.
        montar({ extra: { hierarquia: { poderVertente: 'Acumulativo', infinityVertente: 'Elemental', realidadeTecnica: 1 }, combate: { leis: [{ n: 1 }], copias: [{ n: 1 }] } } });
        render(<ClassificacaoPanel />);
        expect(partesVisiveis()).toEqual(['poder', 'infinity', 'singularidade', 'comum']);
        expect(screen.queryByText(/FOLHEAR|CAPÍTULO 1 DE/)).toBeNull();
        const parteAtiva = () => document.querySelector('[data-parte][aria-pressed="true"]').dataset.parte;
        for (const [id, parte] of [['poder', 'poder'], ['infinity', 'infinity'], ['singularidade', 'singularidade'],
            ['acumulativo', 'poder'], ['elemental', 'infinity'], ['conceitual', 'comum'], ['utilitario', 'comum'], ['realidade', 'comum']]) {
            irParaCapitulo(id);
            expect(parteAtiva()).toBe(parte);
            expect(pressionadas()).toEqual([id]);
        }
    });
    it('Classificação de ficha sem nada correspondente: nem o Mestre vê o Comum', () => {
        montar();
        render(<ClassificacaoPanel />);
        expect(partesVisiveis()).toEqual(['poder', 'infinity', 'singularidade']);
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
