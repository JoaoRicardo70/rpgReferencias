import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ArsenalPanel from './ArsenalPanel';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({ salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()) }));

let mockState;
const espada = (extra = {}) => ({
    id: 1, nome: 'Lâmina Rubra', tipo: 'arma', equipado: false, quantidade: 1, peso: 1, desc: '',
    dadosQtd: 6, dadosFaces: 8, alcance: 2, raridade: 'epico', notasIA: 'Sangra ao acertar.', efeitos: [], efeitosPassivos: [], ...extra,
});
function montar(inventario, over = {}) {
    mockState = {
        minhaFicha: { inventario },
        meuNome: 'Heroi',
        updateFicha: vi.fn((cb) => cb(mockState.minhaFicha)),
        itemEditandoId: null, setItemEditandoId: vi.fn((id) => { mockState.itemEditandoId = id; }),
        efeitosTempArsenal: [], setEfeitosTempArsenal: vi.fn(),
        efeitosTempPassivosArsenal: [], setEfeitosTempPassivosArsenal: vi.fn(),
        ...over,
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(mockState) : mockState));
    return render(<ArsenalPanel />);
}
const wrapper = (c) => c.querySelector('.formulario-recolhivel');

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); Element.prototype.scrollIntoView = vi.fn(); });
afterEach(() => { cleanup(); delete Element.prototype.scrollIntoView; });

describe('ArsenalPanel - formulário de forja recolhível', () => {
    it('com equipamento: barra visível e forja recolhida, mas montada', () => {
        const { container } = montar([espada()]);
        expect(wrapper(container).classList.contains('aberto')).toBe(false);
        expect(container.querySelector('.formulario-recolhivel-barra').textContent).toContain('Forjar novo equipamento');
        expect(container.querySelector('#form-item-box')).toBeTruthy();
    });
    it('clicar na barra abre', () => {
        const { container } = montar([espada()]);
        fireEvent.click(container.querySelector('.formulario-recolhivel-barra'));
        expect(wrapper(container).classList.contains('aberto')).toBe(true);
    });
    it('sem equipamento: aberto e sem barra', () => {
        const { container } = montar([]);
        expect(wrapper(container).classList.contains('aberto')).toBe(true);
        expect(container.querySelector('.formulario-recolhivel-barra')).toBeNull();
    });
    it('só consumíveis/mundanos contam como "sem equipamento"', () => {
        const { container } = montar([{ id: 2, nome: 'Poção', tipo: 'consumivel' }, { id: 3, nome: 'Corda', tipo: 'mundano' }]);
        expect(wrapper(container).classList.contains('aberto')).toBe(true);
    });
    it('EDITAR força aberto e remove a barra', () => {
        const { container, rerender } = montar([espada()]);
        fireEvent.click(screen.getByText('EDITAR'));
        expect(mockState.setItemEditandoId).toHaveBeenCalledWith(1);
        rerender(<ArsenalPanel />);
        expect(wrapper(container).classList.contains('aberto')).toBe(true);
        expect(container.querySelector('.formulario-recolhivel-barra')).toBeNull();
    });
    it('efeitos temporários em rascunho forçam aberto', () => {
        const { container } = montar([espada()], { efeitosTempArsenal: [{ atributo: 'forca', propriedade: 'base', valor: 3 }] });
        expect(wrapper(container).classList.contains('aberto')).toBe(true);
    });
    it('o cartão mostra Dano 6d8, Alcance 2Q, Raridade Epico e a Regra especial', () => {
        const { container } = montar([espada()]);
        const mapa = Object.fromEntries([...container.querySelectorAll('.ficha-tecnica-bloco')].map(b => [b.querySelector('dt').textContent, b.querySelector('dd').textContent]));
        expect(mapa.Dano).toBe('6d8');
        expect(mapa.Alcance).toBe('2Q');
        expect(mapa.Raridade).toBe('Epico');
        expect(container.querySelector('.ficha-tecnica-regra').textContent).toContain('Sangra ao acertar.');
        expect(container.textContent).toContain('Sem efeito extra.');
    });
});
