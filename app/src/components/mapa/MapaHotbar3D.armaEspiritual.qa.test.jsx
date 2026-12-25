import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const ctxMock = { valor: null };
const arsenalMock = { valor: null };
vi.mock('../combate/AtaqueFormContext', () => ({ useAtaqueForm: () => ctxMock.valor }));
vi.mock('../arsenal/ElementosFormContext', () => ({ useElementosForm: () => null }));
vi.mock('../arsenal/ArsenalFormContext', () => ({ useArsenalForm: () => arsenalMock.valor }));
vi.mock('./MapaCombate', () => ({ useAlternarTecnica: () => null }));
vi.mock('./MapaOpcoesGolpe', () => ({ default: () => null }));
vi.mock('../shared/useCegueira', () => ({ useNomeNaTela: () => (n) => n }));

import useStore from '../../stores/useStore';
import { BarraDeAcoes3D } from './MapaHotbar3D';

const montar = ({ arma = {}, inventario = [], mestre = false, ...extra } = {}) => {
    act(() => { useStore.setState({ isMestre: mestre, atorCombate: null }); });
    const ficha = { armaEspiritual: { acessoArma: true, nome: 'Excalibur', danoBase: '2d8', ...arma }, inventario };
    ctxMock.valor = {
        minhaFicha: ficha, poderesAtivos: [], magiasOfensivas: [], armaEquipada: null, alvoAtaque: null,
        podeRolarDano: true, ignorarTravaAcerto: false, setIgnorarTravaAcerto: vi.fn(), rolarDano: vi.fn(), alternarArmaEspiritual: vi.fn(), ...extra,
    };
    return render(<BarraDeAcoes3D />);
};
const ea = () => screen.getByRole('button', { name: /^Excalibur/ });
const tecla = (key) => fireEvent.keyDown(document.body, { key });
const ctx = () => ctxMock.valor;
const arsenal = () => arsenalMock.valor.toggleEquiparItem;

beforeEach(() => { localStorage.clear(); arsenalMock.valor = { toggleEquiparItem: vi.fn() }; });
afterEach(() => { cleanup(); act(() => { useStore.setState({ isMestre: false }); }); });

describe('barra 3D: Arma Espiritual', () => {
    it('desequipada: clique chama alternarArmaEspiritual, nunca o Arsenal, mesmo sem Acerto', () => {
        montar({ arma: { equipada: false }, podeRolarDano: false });
        fireEvent.click(ea());
        expect(ctx().alternarArmaEspiritual).toHaveBeenCalledTimes(1);
        expect(arsenal()).not.toHaveBeenCalled();
        expect(ctx().rolarDano).not.toHaveBeenCalled();
    });
    it('desequipada: Shift+clique e tecla 1 também equipam', () => {
        montar({ arma: { equipada: false } });
        fireEvent.click(ea(), { shiftKey: true });
        tecla('1');
        expect(ctx().alternarArmaEspiritual).toHaveBeenCalledTimes(2);
    });
    it('equipada: clique ataca; Shift+clique desequipa mesmo sem Acerto', () => {
        montar({ arma: { equipada: true } });
        fireEvent.click(ea());
        expect(ctx().rolarDano).toHaveBeenCalledTimes(1);
        expect(ctx().alternarArmaEspiritual).not.toHaveBeenCalled();
        cleanup();
        montar({ arma: { equipada: true }, podeRolarDano: false });
        fireEvent.click(ea(), { shiftKey: true });
        expect(ctx().alternarArmaEspiritual).toHaveBeenCalledTimes(1);
        expect(ctx().rolarDano).not.toHaveBeenCalled();
    });
    it('travada e desequipada (jogador): clique, Shift e tecla não fazem nada', () => {
        montar({ arma: { equipada: false, trancadaParaJogador: true } });
        expect(ea().getAttribute('aria-disabled')).toBe('true');
        fireEvent.click(ea());
        fireEvent.click(ea(), { shiftKey: true });
        expect(tecla('1')).toBe(true);
        expect(ctx().alternarArmaEspiritual).not.toHaveBeenCalled();
        expect(arsenal()).not.toHaveBeenCalled();
    });
    it('travada e equipada (jogador): Shift não desequipa nem ataca; clique ataca', () => {
        montar({ arma: { equipada: true, trancadaParaJogador: true } });
        fireEvent.click(ea(), { shiftKey: true });
        expect(ctx().alternarArmaEspiritual).not.toHaveBeenCalled();
        expect(ctx().rolarDano).not.toHaveBeenCalled();
        fireEvent.click(ea());
        expect(ctx().rolarDano).toHaveBeenCalledTimes(1);
    });
    it('Mestre equipa (tecla) e desequipa (Shift) a EA travada', () => {
        montar({ arma: { equipada: false, trancadaParaJogador: true }, mestre: true });
        expect(tecla('1')).toBe(false);
        expect(ctx().alternarArmaEspiritual).toHaveBeenCalledTimes(1);
        cleanup();
        montar({ arma: { equipada: true, trancadaParaJogador: true }, mestre: true });
        fireEvent.click(ea(), { shiftKey: true });
        expect(ctx().alternarArmaEspiritual).toHaveBeenCalledTimes(1);
    });
    it('virar Mestre com a barra aberta vale também para o teclado (sem ouvinte velho)', () => {
        montar({ arma: { equipada: false, trancadaParaJogador: true } });
        act(() => { useStore.setState({ isMestre: true }); });
        tecla('1');
        expect(ctx().alternarArmaEspiritual).toHaveBeenCalledTimes(1);
    });
    it('contexto sem alternarArmaEspiritual não quebra e não cai no Arsenal', () => {
        montar({ arma: { equipada: false }, alternarArmaEspiritual: undefined });
        expect(() => fireEvent.click(ea())).not.toThrow();
        expect(arsenal()).not.toHaveBeenCalled();
    });
    it('contrato: clique, Shift e tecla 2 não equipam a arma comum', () => {
        montar({ arma: { equipada: true, contrato: true }, inventario: [{ id: 'w1', tipo: 'arma', nome: 'Espada', equipado: false }] });
        const comum = screen.getByRole('button', { name: 'Espada' });
        expect(comum.getAttribute('aria-disabled')).toBe('true');
        expect(comum.title).toMatch(/contrato/i);
        fireEvent.click(comum);
        fireEvent.click(comum, { shiftKey: true });
        expect(tecla('2')).toBe(true);
        expect(arsenal()).not.toHaveBeenCalled();
    });
    it('sem contrato a arma comum continua indo ao Arsenal', () => {
        montar({ arma: { equipada: true }, inventario: [{ id: 'w1', tipo: 'arma', nome: 'Espada', equipado: false }] });
        fireEvent.click(screen.getByRole('button', { name: 'Espada' }));
        expect(arsenal()).toHaveBeenCalledWith('w1');
        expect(ctx().alternarArmaEspiritual).not.toHaveBeenCalled();
    });
});
