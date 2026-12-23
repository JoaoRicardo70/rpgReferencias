import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import BloqueioDepoisEditor from './BloqueioDepoisEditor';
import BloqueiosNaFicha from '../ficha/BloqueiosNaFicha';
import useStore from '../../stores/useStore';
import { salvarFichaSilencioso } from '../../services/firebase-sync';

vi.mock('../../services/firebase-sync', async (importOriginal) => ({
    ...(await importOriginal()),
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));

const base = useStore.getState();
beforeEach(() => { vi.clearAllMocks(); useStore.setState(base, true); });
afterEach(() => cleanup());

const preparar = (item = {}, extra = {}) => useStore.setState({
    meuNome: 'Heroi',
    minhaFicha: { ...base.minhaFicha, poderes: [{ id: 7, nome: 'Modo Heroi', ...item }], combate: {}, ...extra },
    personagens: { Vilao: { poderes: [{ id: 7, nome: 'Outra' }] } },
});
const poder = () => useStore.getState().minhaFicha.poderes[0];
const turnos = () => screen.getByLabelText('Turnos de bloqueio depois de desligar');
const caixa = (nome) => screen.getByRole('checkbox', { name: new RegExp(nome) });

describe('BloqueioDepoisEditor', () => {
    it('sem campo: turnos vazio e nada marcado; nao grava ao montar', () => {
        preparar();
        render(<BloqueioDepoisEditor itemId={7} />);
        expect(turnos().value).toBe('');
        ['Mana', 'Aura', 'Chakra', 'Corpo', 'Técnicas'].forEach(n => expect(caixa(n).checked).toBe(false));
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect('bloqueioDepois' in poder()).toBe(false);
    });
    it('mostra o salvo', () => {
        preparar({ bloqueioDepois: { turnos: 4, energias: ['chakra'], tecnicas: true } });
        render(<BloqueioDepoisEditor itemId={7} />);
        expect(turnos().value).toBe('4');
        expect(caixa('Chakra').checked).toBe(true);
        expect(caixa('Mana').checked).toBe(false);
        expect(caixa('Técnicas').checked).toBe(true);
    });
    it('turnos + energia grava normalizado e salva', () => {
        preparar();
        render(<BloqueioDepoisEditor itemId={7} />);
        fireEvent.change(turnos(), { target: { value: '3' } });
        fireEvent.blur(turnos());
        expect('bloqueioDepois' in poder()).toBe(false); // so turnos: pela metade
        fireEvent.click(caixa('Aura'));
        expect(poder().bloqueioDepois).toEqual({ turnos: 3, energias: ['aura'] });
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(JSON.stringify(poder())).not.toMatch(/undefined|NaN/);
    });
    it('editor pela metade NAO apaga o que estava salvo (turnos invalidos 0 / -2 / 150)', () => {
        preparar({ bloqueioDepois: { turnos: 4, energias: ['chakra'] } });
        render(<BloqueioDepoisEditor itemId={7} />);
        fireEvent.change(turnos(), { target: { value: '0' } });
        fireEvent.blur(turnos());
        expect(poder().bloqueioDepois).toEqual({ turnos: 4, energias: ['chakra'] });
        fireEvent.change(turnos(), { target: { value: '-2' } });
        fireEvent.blur(turnos());
        expect(poder().bloqueioDepois).toEqual({ turnos: 4, energias: ['chakra'] });
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('turnos acima de 99 viram 99 ao gravar', () => {
        preparar({ bloqueioDepois: { turnos: 4, energias: ['chakra'] } });
        render(<BloqueioDepoisEditor itemId={7} />);
        fireEvent.change(turnos(), { target: { value: '150' } });
        fireEvent.blur(turnos());
        expect(poder().bloqueioDepois).toEqual({ turnos: 99, energias: ['chakra'] });
    });
    it('desmarcar a ultima energia (sem tecnicas) com turnos preenchidos NAO apaga o salvo', () => {
        preparar({ bloqueioDepois: { turnos: 4, energias: ['chakra'] } });
        render(<BloqueioDepoisEditor itemId={7} />);
        fireEvent.click(caixa('Chakra'));
        expect(poder().bloqueioDepois).toEqual({ turnos: 4, energias: ['chakra'] });
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('esvaziar os turnos remove o campo (delete, sem undefined) e salva uma vez', () => {
        preparar({ bloqueioDepois: { turnos: 4, energias: ['chakra'] } });
        render(<BloqueioDepoisEditor itemId={7} />);
        fireEvent.change(turnos(), { target: { value: '' } });
        fireEvent.blur(turnos());
        expect('bloqueioDepois' in poder()).toBe(false);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
    });
    it('Enter grava; so Tecnicas tambem vale', () => {
        preparar();
        render(<BloqueioDepoisEditor itemId={7} />);
        fireEvent.change(turnos(), { target: { value: '2' } });
        fireEvent.click(caixa('Técnicas'));
        expect(poder().bloqueioDepois).toEqual({ turnos: 2, tecnicas: true });
        fireEvent.change(turnos(), { target: { value: '5' } });
        fireEvent.keyDown(turnos(), { key: 'Enter' });
        expect(poder().bloqueioDepois).toEqual({ turnos: 5, tecnicas: true });
    });
    it('valor igual ao salvo nao regrava nem salva', () => {
        preparar({ bloqueioDepois: { turnos: 4, energias: ['chakra'] } });
        render(<BloqueioDepoisEditor itemId={7} />);
        fireEvent.blur(turnos());
        fireEvent.keyDown(turnos(), { key: 'Enter' });
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('uso direto e item inexistente: nao renderiza', () => {
        preparar({ uso: 'direto' });
        const { container } = render(<BloqueioDepoisEditor itemId={7} />);
        expect(container.firstChild).toBeNull();
        cleanup();
        preparar();
        const b = render(<BloqueioDepoisEditor itemId={999} />);
        expect(b.container.firstChild).toBeNull();
    });
    it('dado salvo corrompido (string) aparece vazio sem quebrar', () => {
        preparar({ bloqueioDepois: 'lixo' });
        render(<BloqueioDepoisEditor itemId={7} />);
        expect(turnos().value).toBe('');
    });
    it('nao toca outras fichas nem outro item', () => {
        preparar();
        render(<BloqueioDepoisEditor itemId={7} />);
        fireEvent.change(turnos(), { target: { value: '2' } });
        fireEvent.click(caixa('Mana'));
        expect(useStore.getState().personagens.Vilao.poderes[0].bloqueioDepois).toBeUndefined();
    });
});

describe('BloqueiosNaFicha', () => {
    const lista = [{ poderId: 'a', nome: 'Modo Heroi', turnos: 4, restam: 3, energias: ['chakra'] }, { poderId: 'b', nome: 'Outro', turnos: 2, restam: 2, tecnicas: true }];
    it('sem bloqueios nao renderiza nada', () => {
        preparar();
        const { container } = render(<BloqueiosNaFicha />);
        expect(container.firstChild).toBeNull();
    });
    it('lista vazia / objeto lixo: nao renderiza', () => {
        preparar({}, { combate: { bloqueios: [] } });
        expect(render(<BloqueiosNaFicha />).container.firstChild).toBeNull();
        cleanup();
        preparar({}, { combate: { bloqueios: { 0: 'x' } } });
        expect(render(<BloqueiosNaFicha />).container.firstChild).toBeNull();
    });
    it('jogador comum ve os avisos mas NAO o botao Tirar', () => {
        preparar({}, { combate: { bloqueios: lista } });
        useStore.setState({ isMestre: false });
        render(<BloqueiosNaFicha />);
        expect(screen.getByText(/Sem Chakra: 3 turnos \(Modo Heroi\)/)).toBeTruthy();
        expect(screen.getByText(/Sem Técnicas: 2 turnos \(Outro\)/)).toBeTruthy();
        expect(screen.queryByText(/Tirar/)).toBeNull();
    });
    it('Mestre ve o botao e Tirar remove so aquele e salva', () => {
        preparar({}, { combate: { bloqueios: lista } });
        useStore.setState({ isMestre: true });
        render(<BloqueiosNaFicha />);
        const botoes = screen.getAllByText(/Tirar/);
        expect(botoes).toHaveLength(2);
        fireEvent.click(botoes[0]);
        expect(useStore.getState().minhaFicha.combate.bloqueios.map(b => b.poderId)).toEqual(['b']);
        expect(salvarFichaSilencioso).toHaveBeenCalled();
    });
    it('Tirar o ultimo apaga a chave e some a secao', () => {
        preparar({}, { combate: { bloqueios: [lista[0]] } });
        useStore.setState({ isMestre: true });
        const { container } = render(<BloqueiosNaFicha />);
        fireEvent.click(screen.getByText(/Tirar/));
        expect('bloqueios' in useStore.getState().minhaFicha.combate).toBe(false);
        expect(container.firstChild).toBeNull();
    });
    it('aceita objeto do Firebase', () => {
        preparar({}, { combate: { bloqueios: { 0: lista[0] } } });
        render(<BloqueiosNaFicha />);
        expect(screen.getByText(/Modo Heroi/)).toBeTruthy();
    });
});
