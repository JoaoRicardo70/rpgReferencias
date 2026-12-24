import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import useStore from '../../stores/useStore';
import DominioSimplesEditor from './DominioSimplesEditor';
import { salvarFichaSilencioso } from '../../services/firebase-sync';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFichaAlvoImediato: vi.fn(), salvarFirebaseImediato: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(), enviarParaFeed: vi.fn(),
}));

const Envoltorio = () => { const poder = useStore(s => s.minhaFicha.poderes[0]); return <DominioSimplesEditor poder={poder} />; };
const montar = (extra = {}) => {
    useStore.setState({ meuNome: 'Heroi', minhaFicha: { bio: {}, poderes: [{ id: 'h1', nome: 'Barreira', categoria: 'habilidade', ...extra }] }, personagens: {}, cenario: { ativa: 'c1' } });
    render(<Envoltorio />);
};
const salvo = () => useStore.getState().minhaFicha.poderes[0].dominioSimples;
const caixa = () => screen.getByRole('checkbox');
const abrir = () => fireEvent.click(screen.getByRole('button', { name: /^[▼▶] .*Domínio Simples$/ }));
const salvar = () => fireEvent.click(screen.getByText('Salvar'));

beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('caixa absorve', () => {
    it('salva, mostra o selo, reabre marcada e desmarca', () => {
        montar();
        abrir();
        expect(caixa().checked).toBe(false);
        fireEvent.click(caixa()); salvar();
        expect(salvo()).toEqual({ raio: 2, absorve: true });
        expect(screen.getByText(/Absorve a energia gasta$/)).toBeTruthy();
        expect(salvarFichaSilencioso).toHaveBeenCalled();
        abrir();
        expect(caixa().checked).toBe(true);
        fireEvent.click(caixa()); salvar();
        expect(salvo()).toEqual({ raio: 2 });
        expect(screen.queryByText(/Absorve a energia gasta$/)).toBeNull();
    });
    it('fechar sem salvar descarta a marcacao', () => {
        montar({ dominioSimples: { raio: 4 } });
        abrir(); fireEvent.click(caixa()); abrir();
        expect(salvo()).toEqual({ raio: 4 });
        abrir();
        expect(caixa().checked).toBe(false);
    });
});
