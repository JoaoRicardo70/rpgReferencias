import React from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import RelicarioPanel from './RelicarioPanel';
import useStore from '../../stores/useStore';
import { capitulosVisiveis, partesVisiveis } from './testeNavegacaoFicha';

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));

let mockState;
function montarStore({ isMestre, acessoArma, semFlag = false, conteudo = false }) {
    const arma = {
        nome: conteudo ? 'Excalibur' : '', epiteto: '', cantico: '', danoBase: '', avatarHumano: '', avatarArma: '',
        passivas: [], runas: [], formas: [], formasVerdadeiras: [],
    };
    if (!semFlag) arma.acessoArma = acessoArma;
    mockState = {
        minhaFicha: { inventario: [], notas: [], armaEspiritual: arma },
        meuNome: 'Heroi', isMestre,
        updateFicha: vi.fn((cb) => cb(mockState.minhaFicha)),
        // campos do Arsenal (ArsenalFormProvider, capítulo 5)
        itemEditandoId: null, setItemEditandoId: vi.fn(),
        efeitosTempArsenal: [], setEfeitosTempArsenal: vi.fn(),
        efeitosTempPassivosArsenal: [], setEfeitosTempPassivosArsenal: vi.fn(),
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(mockState) : mockState));
}
const opcoes = (c) => capitulosVisiveis(c).map(t => t.toUpperCase());
// A caixa do Mestre que libera a Arma. As de Indesviável e Imbloqueável, do formulário de armas, não contam.
const checkbox = (c) => [...c.querySelectorAll('input[type="checkbox"]')].find(i => !i.closest('.sem-defesa')) || null;

beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); localStorage.removeItem('rpgRelicarioParte'); });

describe('RelicarioPanel > acesso à Arma Espiritual', () => {
    it('jogador sem acesso: só Arsenal e Suprimentos, sem Altar nem aviso, sem checkbox', () => {
        montarStore({ isMestre: false, acessoArma: false });
        const { container } = render(<RelicarioPanel />);
        const o = opcoes(container);
        expect(o.length).toBe(2);
        expect(o.join('|')).toContain('ARSENAL MÍSTICO');
        expect(o.join('|')).toContain('SUPRIMENTOS');
        expect(o.join('|')).not.toContain('ALTAR DA RELÍQUIA');
        expect(container.textContent).not.toContain('Exclusivo da');
        expect(checkbox(container)).toBeNull();
        expect(container.textContent).toContain('Forjar Equipamento');
    });

    it('jogador com acesso vê a parte da Arma (4 capítulos) e o Arsenal, sem Fantasma nem checkbox', () => {
        montarStore({ isMestre: false, acessoArma: true });
        const { container } = render(<RelicarioPanel />);
        expect(partesVisiveis(container)).toEqual(['arma', 'arsenal']);
        const o = opcoes(container);
        expect(o.length).toBe(4);
        expect(o.join('|')).toContain('ALTAR DA RELÍQUIA');
        expect(container.textContent).toContain('Exclusivo da');
        expect(checkbox(container)).toBeNull();
    });

    it('ficha antiga sem flag: com conteúdo mantém acesso (parte da Arma), vazia não (só 2 capítulos)', () => {
        montarStore({ isMestre: false, semFlag: true, conteudo: true });
        let r = render(<RelicarioPanel />);
        expect(partesVisiveis(r.container)).toEqual(['arma', 'arsenal']);
        cleanup();
        montarStore({ isMestre: false, semFlag: true, conteudo: false });
        r = render(<RelicarioPanel />);
        expect(partesVisiveis(r.container)).toEqual([]);
        expect(opcoes(r.container).length).toBe(2);
    });

    it('Mestre vê as 3 partes mesmo sem acesso (seladas com cadeado) e o selo da Arma reflete a flag', () => {
        montarStore({ isMestre: true, acessoArma: false });
        const { container } = render(<RelicarioPanel />);
        expect(partesVisiveis(container)).toEqual(['arma', 'fantasma', 'arsenal']);
        expect(container.querySelectorAll('.relicario-parte--selada')).toHaveLength(2);
        expect(checkbox(container)).not.toBeNull();
        expect(checkbox(container).checked).toBe(false);
    });

    it('checkbox do Mestre alterna ficha.armaEspiritual.acessoArma', () => {
        montarStore({ isMestre: true, acessoArma: false });
        const { container } = render(<RelicarioPanel />);
        fireEvent.click(checkbox(container));
        expect(mockState.minhaFicha.armaEspiritual.acessoArma).toBe(true);
        fireEvent.click(checkbox(container));
        expect(mockState.minhaFicha.armaEspiritual.acessoArma).toBe(false);
    });

    it('Mestre com ficha antiga sem flag: grava o valor derivado ao montar', () => {
        montarStore({ isMestre: true, semFlag: true, conteudo: true });
        render(<RelicarioPanel />);
        expect(mockState.minhaFicha.armaEspiritual.acessoArma).toBe(true);
    });
});
