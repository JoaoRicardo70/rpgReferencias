import React from 'react';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import PoderesPanel from './PoderesPanel';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore');
vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    uploadImagem: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')),
}));

let mockState;
const poder = (extra = {}) => ({
    id: 1, nome: 'Rajada', categoria: 'habilidade', ativa: false, efeitos: [], efeitosPassivos: [], formas: [],
    dadosQtd: 6, dadosFaces: 8, custoPercentual: 15, notasIA: 'Ignora cobertura leve.', ...extra,
});
function montar(poderes, over = {}) {
    mockState = {
        minhaFicha: { poderes, vida: { atual: 100 }, mana: { atual: 100 }, aura: { atual: 100 }, chakra: { atual: 100 }, corpo: { atual: 100 } },
        updateFicha: vi.fn((cb) => cb(mockState.minhaFicha)),
        meuNome: 'Heroi', isMestre: true,
        efeitosTemp: [], setEfeitosTemp: vi.fn(),
        efeitosTempPassivos: [], setEfeitosTempPassivos: vi.fn(),
        poderEditandoId: null,
        setPoderEditandoId: vi.fn((id) => { mockState.poderEditandoId = id; }),
        ...over,
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(mockState) : mockState));
    return render(<PoderesPanel />);
}
const wrapper = (c) => c.querySelector('.formulario-recolhivel');

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); Element.prototype.scrollIntoView = vi.fn(); });
afterEach(() => { cleanup(); delete Element.prototype.scrollIntoView; });

describe('PoderesAreaCentral - formulário recolhível', () => {
    it('com poderes na lista: mostra a barra e o formulário fica recolhido', () => {
        const { container } = montar([poder()]);
        expect(wrapper(container).classList.contains('aberto')).toBe(false);
        const barra = container.querySelector('.formulario-recolhivel-barra');
        expect(barra).toBeTruthy();
        expect(barra.textContent).toMatch(/Criar habilidade/i);
        // o formulário continua montado
        expect(within(wrapper(container)).getByText(/Criar Novo\(a\) Habilidade/i)).toBeTruthy();
    });
    it('clicar na barra abre o formulário', () => {
        const { container } = montar([poder()]);
        fireEvent.click(container.querySelector('.formulario-recolhivel-barra'));
        expect(wrapper(container).classList.contains('aberto')).toBe(true);
    });
    it('lista vazia: aberto e sem barra', () => {
        const { container } = montar([]);
        expect(wrapper(container).classList.contains('aberto')).toBe(true);
        expect(container.querySelector('.formulario-recolhivel-barra')).toBeNull();
    });
    it('poder de outra categoria não conta: a aba Habilidades fica forçada aberta', () => {
        const { container } = montar([poder({ categoria: 'forma' })]);
        expect(wrapper(container).classList.contains('aberto')).toBe(true);
    });
    it('Reescrever força o formulário aberto e tira a barra', () => {
        const { container, rerender } = montar([poder()]);
        fireEvent.click(screen.getByText('Reescrever'));
        expect(mockState.setPoderEditandoId).toHaveBeenCalledWith(1);
        rerender(<PoderesPanel />);
        expect(wrapper(container).classList.contains('aberto')).toBe(true);
        expect(container.querySelector('.formulario-recolhivel-barra')).toBeNull();
    });
    it('rascunho com nome (efeitos temporários) força aberto', () => {
        const { container } = montar([poder()], { efeitosTemp: [{ atributo: 'forca', propriedade: 'base', valor: 5 }] });
        expect(wrapper(container).classList.contains('aberto')).toBe(true);
    });
    it('o cartão mostra os blocos (Dano 6d8, Custo 15%) e a Regra especial; sem "Anotação Adicional"', () => {
        const { container } = montar([poder()]);
        const dts = [...container.querySelectorAll('.ficha-tecnica-bloco dt')].map(n => n.textContent);
        expect(dts).toContain('Dano');
        const dano = [...container.querySelectorAll('.ficha-tecnica-bloco')].find(b => b.querySelector('dt').textContent === 'Dano');
        expect(dano.querySelector('dd').textContent).toBe('6d8');
        expect(container.querySelector('.ficha-tecnica-regra').textContent).toContain('Regra especial');
        expect(container.querySelector('.ficha-tecnica-regra').textContent).toContain('Ignora cobertura leve.');
        expect(container.textContent).not.toContain('Anotação Adicional');
    });
    it('estados aplicados aparecem como etiquetas no cartão', () => {
        const { container } = montar([poder({ aplicaEstados: [{ id: 'sangrando', stacks: 2, duracao: '2' }] })]);
        expect(container.querySelector('.ficha-tecnica-etiqueta.estado').textContent).toBe('🩸 Sangrando x2 · 2t');
    });
});
