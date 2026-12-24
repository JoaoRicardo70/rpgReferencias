import React from 'react';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import { carregarContadorDePedidos } from '../../hooks/useQtdPedidosSexta';
import BarraCelular from './BarraCelular';
import useStore from '../../stores/useStore';

beforeAll(async () => { await carregarContadorDePedidos(); });
beforeEach(() => {
    useStore.setState({ abaAtiva: 'aba-Ficha Def', isMestre: false, souMestreReal: false, sextaFeiraPendentes: {}, sextaGavetaAberta: false, sextaRecados: [] });
});
afterEach(() => cleanup());

const botao = (nome) => screen.getByRole('button', { name: nome });
const folha = () => document.querySelector('.barra-celular-folha');

describe('📱 BarraCelular', () => {
    it('mostra Ficha, Combate, Mapa, Sexta e Mais, marcando a aba atual', () => {
        render(<BarraCelular />);
        ['Ficha', 'Combate', 'Mapa', 'Sexta-Feira', 'Mais áreas'].forEach(n => expect(botao(n)).toBeTruthy());
        expect(botao('Ficha').getAttribute('aria-current')).toBe('page');
        fireEvent.click(botao('Mapa'));
        expect(useStore.getState().abaAtiva).toBe('aba-mapa');
        expect(botao('Mapa').className).toContain('ativa');
    });
    it('Sexta abre e fecha a gaveta; escolher uma aba fecha a gaveta', () => {
        render(<BarraCelular />);
        fireEvent.click(botao('Sexta-Feira'));
        expect(useStore.getState().sextaGavetaAberta).toBe(true);
        expect(botao('Sexta-Feira').getAttribute('aria-expanded')).toBe('true');
        expect(botao('Ficha').getAttribute('aria-current')).toBeNull();
        fireEvent.click(botao('Combate'));
        expect(useStore.getState().sextaGavetaAberta).toBe(false);
        expect(useStore.getState().abaAtiva).toBe('aba-combate');
    });
    it('na aba Oráculo o botão da Sexta só marca onde você está (não abre a gaveta por cima)', () => {
        useStore.setState({ abaAtiva: 'aba-oraculo' });
        render(<BarraCelular />);
        fireEvent.click(botao('Sexta-Feira'));
        expect(useStore.getState().sextaGavetaAberta).toBe(false);
        expect(botao('Sexta-Feira').className).toContain('ativa');
    });
    it('recados novos aparecem no botão da Sexta', () => {
        useStore.setState({ sextaRecados: [{ id: 'a' }, { id: 'b' }] });
        render(<BarraCelular />);
        expect(botao('Sexta-Feira: 2 recado(s) novo(s)')).toBeTruthy();
        expect(document.querySelector('.barra-celular-btn.sexta .barra-celular-selo').textContent).toBe('2');
    });
    it('"Mais" abre a folha (no body) com as outras áreas e a sessão; escolher fecha e navega', () => {
        const { container } = render(<BarraCelular sessao={<div data-testid="sessao">sala</div>} />);
        fireEvent.click(botao('Mais áreas'));
        expect(folha()).toBeTruthy();
        expect(container.contains(folha())).toBe(false);
        const f = within(folha());
        expect(f.getByText('Grimório')).toBeTruthy();
        expect(f.queryByText('Painel do Mestre')).toBeNull();
        expect(f.queryByText('Mapa')).toBeNull();
        expect(screen.getByTestId('sessao')).toBeTruthy();
        fireEvent.click(f.getByText('Grimório'));
        expect(useStore.getState().abaAtiva).toBe('aba-grimorio');
        expect(folha()).toBeNull();
        expect(botao('Mais áreas').className).toContain('ativa');
    });
    it('a folha fecha com Esc, com o X e tocando fora', () => {
        render(<BarraCelular />);
        fireEvent.click(botao('Mais áreas'));
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(folha()).toBeNull();
        fireEvent.click(botao('Mais áreas'));
        fireEvent.click(within(folha()).getByRole('button', { name: 'Fechar' }));
        expect(folha()).toBeNull();
        fireEvent.click(botao('Mais áreas'));
        fireEvent.click(document.querySelector('.barra-celular-fundo'));
        expect(folha()).toBeNull();
    });
    it('o Mestre vê o Painel do Mestre no "Mais"', () => {
        useStore.setState({ isMestre: true });
        render(<BarraCelular />);
        fireEvent.click(botao('Mais áreas'));
        expect(within(folha()).getByText('Painel do Mestre')).toBeTruthy();
    });
});

describe('📱 escolher o modo de navegação no celular', () => {
    it('guarda a escolha para a tela grande, mas não tira a pessoa da aba onde está', () => {
        useStore.setState({ naTelaDeCelular: true, abaAtiva: 'aba-perfil', modoNavegacao: 'orbe' });
        useStore.getState().setModoNavegacao('mesa');
        expect(useStore.getState().modoNavegacao).toBe('mesa');
        expect(useStore.getState().abaAtiva).toBe('aba-perfil');
        useStore.getState().setModoNavegacao('hub');
        expect(useStore.getState().abaAtiva).toBe('aba-perfil');
        useStore.setState({ naTelaDeCelular: false });
        useStore.getState().setModoNavegacao('mesa');
        expect(useStore.getState().abaAtiva).toBe('aba-mapa');
        useStore.setState({ modoNavegacao: 'orbe', abaAtiva: 'aba-Ficha Def' });
    });
    it('o foco vai para o ✕ ao abrir a folha e volta para o "Mais" ao fechar', () => {
        useStore.setState({ naTelaDeCelular: true });
        render(<BarraCelular />);
        fireEvent.click(botao('Mais áreas'));
        expect(document.activeElement).toBe(within(folha()).getByRole('button', { name: 'Fechar' }));
        fireEvent.keyDown(window, { key: 'Escape' });
        expect(document.activeElement).toBe(botao('Mais áreas'));
    });
});
