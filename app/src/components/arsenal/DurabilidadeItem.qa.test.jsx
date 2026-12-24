import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import DurabilidadeItem from './DurabilidadeItem';
import { ArsenalFormProvider, useArsenalForm } from './ArsenalFormContext';
import { RelicarioProvider, useRelicario } from '../Ficha Def/RelicarioPanel';
import useStore from '../../stores/useStore';
import { enviarParaFeed, salvarFichaSilencioso } from '../../services/firebase-sync';

vi.mock('../../services/firebase-sync', () => ({
    enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    uploadImagem: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(),
}));

const item = (extra = {}) => ({ id: 7, nome: 'Espada', tipo: 'arma', equipado: true, efeitos: [], ...extra });
const montar = (i = item()) => { useStore.setState({ minhaFicha: { inventario: [i] }, meuNome: 'Heroi', isMestre: true }); };
const atual = () => useStore.getState().minhaFicha.inventario[0];
const tela = () => render(<DurabilidadeItem itemId={7} />);
const limite = () => screen.getByLabelText('Dano direto que o item aguenta');
const definirLimite = (v) => { fireEvent.change(limite(), { target: { value: v } }); act(() => { fireEvent.blur(limite()); }); };
const acertar = (v) => { fireEvent.change(screen.getByLabelText('Dano no item'), { target: { value: v } }); act(() => { fireEvent.click(screen.getByText('Acertar o item')); }); };

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => cleanup());

describe('DurabilidadeItem', () => {
    it('item inexistente nao renderiza', () => {
        montar();
        expect(render(<DurabilidadeItem itemId={999} />).container.innerHTML).toBe('');
    });
    it('sair do campo sem mudar nao salva', () => {
        montar(); tela();
        act(() => { fireEvent.blur(limite()); });
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(atual().durabilidade).toBeUndefined();
    });
    it('define o limite, apanha, quebra: desequipa e anuncia', () => {
        montar(); tela();
        definirLimite('10');
        expect(atual().durabilidade).toEqual({ max: 10, atual: 10 });
        acertar('4');
        expect(screen.getByText('Resta 6 de 10')).toBeTruthy();
        expect(atual().equipado).toBe(true);
        expect(enviarParaFeed).not.toHaveBeenCalled();
        acertar('6');
        expect(atual().equipado).toBe(false);
        expect(screen.getByText('QUEBRADO')).toBeTruthy();
        expect(screen.queryByText('Acertar o item')).toBeNull();
        expect(enviarParaFeed.mock.calls[0][0].texto).toBe('🪨 Espada de Heroi quebrou!');
    });
    it('consertar', () => {
        montar(item({ equipado: false, durabilidade: { max: 10, atual: 0 } })); tela();
        act(() => { fireEvent.click(screen.getByText('Consertar')); });
        expect(atual().durabilidade).toEqual({ max: 10, atual: 10 });
        expect(atual().equipado).toBe(false);
        expect(screen.queryByText('Consertar')).toBeNull();
    });
    it('mudar o limite nao conserta', () => {
        montar(item({ equipado: false, durabilidade: { max: 10, atual: 0 } })); tela();
        definirLimite('100');
        expect(atual().durabilidade).toEqual({ max: 100, atual: 0 });
        definirLimite('5');
        expect(atual().durabilidade).toEqual({ max: 5, atual: 0 });
    });
    it('Enter grava; apagar o campo remove a durabilidade', () => {
        montar(); tela();
        fireEvent.change(limite(), { target: { value: '20' } });
        act(() => { fireEvent.keyDown(limite(), { key: 'Enter' }); });
        expect(atual().durabilidade).toEqual({ max: 20, atual: 20 });
        definirLimite('');
        expect('durabilidade' in atual()).toBe(false);
        expect(screen.queryByText('Acertar o item')).toBeNull();
    });
    it('botao de acertar desligado sem dano valido', () => {
        montar(item({ durabilidade: { max: 10 } })); tela();
        expect(screen.getByText('Acertar o item').disabled).toBe(true);
    });
});

describe('equipar item quebrado', () => {
    let api;
    const Sonda = ({ usar }) => { api = usar(); return null; };
    const quebrado = () => item({ equipado: false, durabilidade: { max: 10, atual: 0 } });

    it.each([
        ['Arsenal', ArsenalFormProvider, useArsenalForm, 'toggleEquiparItem'],
        ['Relicario', RelicarioProvider, useRelicario, 'toggleEquiparById'],
    ])('%s recusa o quebrado e aceita depois de consertado', (_, Provider, usar, fn) => {
        montar(quebrado());
        render(<Provider><Sonda usar={usar} /></Provider>);
        vi.clearAllMocks(); // o Provider pode salvar ao montar
        act(() => { api[fn](7); });
        expect(atual().equipado).toBe(false);
        expect(window.alert).toHaveBeenCalledWith(expect.stringContaining('quebrado'));
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        act(() => { useStore.getState().updateFicha(f => { f.inventario[0].durabilidade.atual = 10; }); });
        act(() => { api[fn](7); });
        expect(atual().equipado).toBe(true);
    });
    it.each([
        ['Arsenal', ArsenalFormProvider, useArsenalForm, 'toggleEquiparItem'],
        ['Relicario', RelicarioProvider, useRelicario, 'toggleEquiparById'],
    ])('%s ainda deixa desequipar um quebrado que ficou equipado', (_, Provider, usar, fn) => {
        montar(item({ equipado: true, durabilidade: { max: 10, atual: 0 } }));
        render(<Provider><Sonda usar={usar} /></Provider>);
        vi.clearAllMocks(); // o Provider pode salvar ao montar
        act(() => { api[fn](7); });
        expect(atual().equipado).toBe(false);
    });
});
