import React from 'react';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { carregarContadorDePedidos } from '../../hooks/useQtdPedidosSexta';
import BarraCelular from './BarraCelular';
import useStore from '../../stores/useStore';

let ordenar;
beforeAll(async () => { const m = await carregarContadorDePedidos(); ordenar = m.ordenarPedidosPendentes; });
beforeEach(() => {
    useStore.setState({ abaAtiva: 'aba-Ficha Def', isMestre: false, souMestreReal: false, sextaFeiraPendentes: {}, sextaGavetaAberta: false, sextaRecados: [] });
});
afterEach(() => cleanup());

const botao = (nome) => screen.getByRole('button', { name: nome });
const mais = () => document.querySelector('.barra-celular-btn[aria-haspopup="dialog"]');
const folha = () => document.querySelector('.barra-celular-folha');
const pedidos = (n) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${i}`, { tipo: 'poder', alvo: 'Ana', solicitante: 'Ana', em: i + 1, avisos: [], objeto: { nome: `Golpe ${i}`, categoria: 'habilidade' } }]));

describe('BarraCelular: selo de pedidos', () => {
    it('Mestre vê o selo no "Mais" e no "Painel do Mestre", com rótulo acessível', () => {
        const p = pedidos(3);
        const n = ordenar(p).length;
        expect(n).toBe(3);
        useStore.setState({ isMestre: true, sextaFeiraPendentes: p });
        render(<BarraCelular />);
        expect(botao('Mais áreas: 3 pedido(s) aguardando aprovação')).toBeTruthy();
        expect(mais().querySelector('.barra-celular-selo').textContent).toBe('3');
        fireEvent.click(mais());
        const mestre = within(folha()).getByText('Painel do Mestre').closest('button');
        expect(mestre.querySelector('.barra-celular-selo').textContent).toBe('3');
        expect(folha().querySelectorAll('.barra-celular-selo')).toHaveLength(1);
    });
    it('acima de 9 mostra 9+ (pedidos e recados)', () => {
        useStore.setState({ isMestre: true, sextaFeiraPendentes: pedidos(12), sextaRecados: Array.from({ length: 10 }, (_, i) => ({ id: i })) });
        render(<BarraCelular />);
        expect(mais().querySelector('.barra-celular-selo').textContent).toBe('9+');
        expect(document.querySelector('.barra-celular-btn.sexta .barra-celular-selo').textContent).toBe('9+');
    });
    it('jogador não vê selo de pedidos', () => {
        useStore.setState({ sextaFeiraPendentes: pedidos(2) });
        render(<BarraCelular />);
        expect(botao('Mais áreas')).toBeTruthy();
        expect(mais().querySelector('.barra-celular-selo')).toBeNull();
    });
});

describe('BarraCelular: folha "Mais"', () => {
    it('atributos aria do botão e do diálogo; o botão alterna', () => {
        render(<BarraCelular />);
        expect(screen.getByRole('navigation', { name: 'Navegação' })).toBeTruthy();
        expect(mais().getAttribute('aria-expanded')).toBe('false');
        fireEvent.click(mais());
        expect(mais().getAttribute('aria-expanded')).toBe('true');
        const d = screen.getByRole('dialog', { name: 'Mais áreas' });
        expect(d.getAttribute('aria-modal')).toBe('true');
        fireEvent.click(mais());
        expect(folha()).toBeNull();
    });
    it('tocar dentro da folha não a fecha; outra tecla não fecha', () => {
        render(<BarraCelular />);
        fireEvent.click(mais());
        fireEvent.click(folha());
        fireEvent.click(folha().querySelector('.barra-celular-grade'));
        fireEvent.keyDown(window, { key: 'Enter' });
        expect(folha()).toBeTruthy();
    });
    it('o ouvinte de Esc é removido ao fechar e ao desmontar', () => {
        const add = vi.spyOn(window, 'addEventListener');
        const rem = vi.spyOn(window, 'removeEventListener');
        const { unmount } = render(<BarraCelular />);
        fireEvent.click(mais());
        const ouvinte = add.mock.calls.find(c => c[0] === 'keydown')[1];
        unmount();
        expect(rem.mock.calls.some(c => c[0] === 'keydown' && c[1] === ouvinte)).toBe(true);
        expect(folha()).toBeNull();
        add.mockRestore(); rem.mockRestore();
    });
    it('destino atual vem marcado com aria-current', () => {
        useStore.setState({ abaAtiva: 'aba-grimorio' });
        render(<BarraCelular />);
        fireEvent.click(mais());
        const atual = folha().querySelectorAll('[aria-current="page"]');
        expect(atual).toHaveLength(1);
        expect(atual[0].textContent).toContain('Grimório');
    });
    it('abrir a Sexta fecha a folha; navegar tira o foco de um campo', () => {
        render(<><input data-testid="campo" /><BarraCelular /></>);
        fireEvent.click(mais());
        fireEvent.click(botao('Sexta-Feira'));
        expect(folha()).toBeNull();
        screen.getByTestId('campo').focus();
        fireEvent.click(botao('Combate'));
        expect(document.activeElement).toBe(document.body);
    });
    it('segundo toque na Sexta fecha a gaveta', () => {
        render(<BarraCelular />);
        fireEvent.click(botao('Sexta-Feira'));
        fireEvent.click(botao('Sexta-Feira'));
        expect(useStore.getState().sextaGavetaAberta).toBe(false);
        expect(botao('Sexta-Feira').getAttribute('aria-controls')).toBe('sexta-gaveta');
    });
});
