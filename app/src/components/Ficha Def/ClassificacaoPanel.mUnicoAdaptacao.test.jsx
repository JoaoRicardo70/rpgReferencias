import { render, screen, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ClassificacaoPanel from './ClassificacaoPanel';
import useStore from '../../stores/useStore';
import { irParaCapitulo, comCapituloAcumulativo } from './testeNavegacaoFicha';

// ---------------------------------------------------------------------------
// QA — A Balança de Adaptação (injetar mUnico à mão) e o Cofre de Evolução saíram da Classificação a pedido do usuário: no
// Acumulativo ficam só os Stacks por Turno e a Adaptação automática (core/adaptacao.js). O Multiplicador Único que já foi
// injetado continua na ficha (ninguém apaga dano.mUnico) e segue valendo no Poder.
// ---------------------------------------------------------------------------

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn() }));

function montar(ficha) {
    comCapituloAcumulativo(ficha); // o capítulo é do Acumulativo (testeNavegacaoFicha.js)
    const estado = { minhaFicha: ficha, updateFicha: vi.fn((cb) => cb(ficha)), isMestre: true, personagens: {} };
    useStore.mockImplementation((sel) => (sel ? sel(estado) : estado));
    return estado;
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('ClassificacaoPanel — sem Balança nem Cofre', () => {
    it('Marcadores & Adaptação não tem mais a Balança nem o Cofre', () => {
        montar({ combate: { danoAbsorvido: 50000, danoTotalRecebido: 10 } });
        render(<ClassificacaoPanel />);
        irParaCapitulo('acumulativo');
        expect(screen.queryByText(/Balança de Adaptação/)).toBeNull();
        expect(screen.queryByText(/Cofre de Evolução/)).toBeNull();
        expect(screen.queryByText(/INJETAR BÔNUS/)).toBeNull();
        expect(screen.getByText('Stacks por Turno')).toBeTruthy();
    });

    it('o mUnico já injetado continua intacto na ficha', () => {
        const ficha = { dano: { mUnico: '1.20,1.50' } };
        montar(ficha);
        render(<ClassificacaoPanel />);
        irParaCapitulo('acumulativo');
        expect(ficha.dano.mUnico).toBe('1.20,1.50');
    });

    it('a Forja de Calamidade saiu das abas', () => {
        montar({ hierarquia: { infinity: true, infinityVertente: 'Acumulativo' } });
        render(<ClassificacaoPanel />);
        expect(document.querySelector('[data-capitulo="forja"]')).toBeNull();
        expect(document.querySelector('[data-parte-capitulos~="forja"]')).toBeNull();
    });
});
