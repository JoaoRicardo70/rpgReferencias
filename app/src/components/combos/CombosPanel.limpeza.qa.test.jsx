import React from 'react';
import { render, cleanup, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import CombosPanel from './CombosPanel';
import useStore from '../../stores/useStore';
import { normalizarCombo, exportarCombos } from '../../core/combos';

vi.mock('../../stores/useStore', async (importOriginal) => ({ ...(await importOriginal()), default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn() }));

let ficha;
function montar(extra = {}) {
    ficha = { combos: [], followUps: [], poderes: [], ataquesElementais: [], inventario: [], combate: {}, ...extra };
    const state = { minhaFicha: ficha, meuNome: 'H', updateFicha: vi.fn((cb) => cb(ficha)), adicionarAviso: vi.fn() };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    return render(<CombosPanel />);
}
const io = (c) => c.querySelector('details.combos-io');
const caixa = () => screen.getByLabelText('Texto dos Combos (JSON)');
beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('CombosPanel - limpeza', () => {
    it('Novo Combo abre o editor', () => {
        montar();
        fireEvent.click(screen.getByRole('button', { name: /Novo Combo/ }));
        expect(screen.getByRole('group', { name: 'Editor de Combo' })).toBeTruthy();
    });
    it('Novo Follow Up abre o editor', () => {
        montar();
        fireEvent.click(screen.getByRole('button', { name: /Novo Follow Up/ }));
        expect(screen.getByRole('group', { name: 'Editor de Follow Up' })).toBeTruthy();
    });
    it('Importar/Exportar comeca recolhido e continua importando', () => {
        const texto = JSON.stringify(exportarCombos({ combos: [normalizarCombo({ id: 'c1', nome: 'Danca', iniciador: { nome: 'Corte' }, passos: [{ nome: 'Giro' }] })] }));
        const { container } = montar();
        expect(io(container).open).toBe(false);
        fireEvent.change(caixa(), { target: { value: texto } });
        fireEvent.click(screen.getByRole('button', { name: /Importar$/ }));
        expect(ficha.combos.map(c => c.nome)).toEqual(['Danca']);
    });
    it('texto invalido mostra aviso e o painel fica aberto', () => {
        const { container } = montar();
        fireEvent.change(caixa(), { target: { value: 'isto nao e json' } });
        fireEvent.click(screen.getByRole('button', { name: /Importar$/ }));
        expect(container.querySelector('.combo-aviso')).toBeTruthy();
        expect(io(container).open).toBe(true);
    });
    it('aviso some numa importacao seguinte sem avisos, mas o painel continua aberto', () => {
        const texto = JSON.stringify(exportarCombos({ combos: [normalizarCombo({ id: 'c9', nome: 'Onda', iniciador: { nome: 'A' }, passos: [{ nome: 'B' }] })] }));
        const { container } = montar();
        const importar = () => fireEvent.click(screen.getByRole('button', { name: /Importar$/ }));
        fireEvent.change(caixa(), { target: { value: 'ruim' } });
        importar();
        fireEvent.change(caixa(), { target: { value: texto } });
        importar();
        expect(container.querySelector('.combo-aviso')).toBeNull();
        expect(io(container).open).toBe(true);
    });
});
