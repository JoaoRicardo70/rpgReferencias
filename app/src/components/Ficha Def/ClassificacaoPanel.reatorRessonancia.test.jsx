import { render, screen, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ClassificacaoPanel from './ClassificacaoPanel';
import useStore from '../../stores/useStore';
import { irParaCapitulo } from './testeNavegacaoFicha';

// ---------------------------------------------------------------------------
// QA — Reator de Ressonância (Vertente Elemental). Antes ele mostrava "Mana + Aura + Chakra = Dano Flat Estimado", um número que
// nenhuma conta usava. Agora mostra o que a Vertente faz de verdade: o Domínio do elemento oficial (treinado x piso do nível,
// core/vertentes.js) e as Habilidades de natureza Elemental (Ressonância Natural, core/engine.js). Abrir o capítulo nunca derruba a tela.
// ---------------------------------------------------------------------------

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));

function montar(ficha, extra = {}) {
    const estado = { minhaFicha: ficha, updateFicha: vi.fn((cb) => cb(ficha)), isMestre: true, personagens: {}, ...extra };
    useStore.mockImplementation((sel) => (sel ? sel(estado) : estado));
    return estado;
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('ClassificacaoPanel — Reator de Ressonância', () => {
    it('ficha sem nada Elemental: nem o Mestre vê o Reator', () => {
        montar({ poderes: [] });
        render(<ClassificacaoPanel />);
        expect(document.querySelector('[data-capitulo="elemental"], [data-parte-capitulos~="elemental"]')).toBeNull();
    });

    it('Poder Elemental ainda selado: o Mestre vê o Reator na parte, sem nível Elemental liberado', () => {
        montar({ hierarquia: { poderVertente: 'Elemental' }, poderes: [] });
        render(<ClassificacaoPanel />);
        expect(() => irParaCapitulo('elemental')).not.toThrow();
        expect(screen.getByText(/Nenhum nível Elemental/)).toBeTruthy();
        expect(screen.getByText(/Nenhuma Habilidade com natureza Elemental/)).toBeTruthy();
    });

    it('Infinity Elemental de Fogo: Domínio treinado 2 vira 6 (piso do Infinity)', () => {
        montar({ hierarquia: { infinity: true, infinityVertente: 'Elemental', infinityElemento: 'Fogo' }, dominios: { Fogo: { nivel: 2 } }, poderes: [] });
        render(<ClassificacaoPanel />);
        irParaCapitulo('elemental');
        const linha = screen.getByText(/Domínio treinado 2/);
        expect(linha.textContent).toMatch(/piso 6/);
        expect(linha.querySelector('strong').textContent).toBe('6');
    });

    it('lista as Habilidades Elementais com a % que entra no Poder do golpe', () => {
        montar({ hierarquia: { poder: true, poderVertente: 'Elemental', poderElemento: 'Raio' }, poderes: [{ id: 1, nome: 'Chidori', vertente: 'Elemental', elemento: 'Raio', custoPercentual: 20 }] });
        render(<ClassificacaoPanel />);
        irParaCapitulo('elemental');
        expect(screen.getByText('Chidori')).toBeTruthy();
        expect(screen.getByText(/20% de Mana, Aura e Chakra entram no Poder do golpe/)).toBeTruthy();
    });
});
