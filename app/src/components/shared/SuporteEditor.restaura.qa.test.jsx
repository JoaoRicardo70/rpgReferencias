import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn(), enviarParaFeed: vi.fn(),
}));

import * as sync from '../../services/firebase-sync';
import useStore from '../../stores/useStore';
import SuporteEditor from './SuporteEditor';

const vital = (base, atual) => ({ base, nome: 'v', atual, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', reducaoCusto: 0, regeneracao: 0 });
const fichaBase = (inventario) => ({
    vida: vital(1e9, 1e6), mana: vital(1e8, 0), aura: vital(1e8, 0), chakra: vital(1e8, 0), corpo: vital(1e8, 0),
    forca: vital(100), poderes: [], ataquesElementais: [], inventario, bio: {}, combate: {},
});
const poçao = (extra = {}) => ({ id: 'p1', nome: 'Pocao Azul', tipo: 'consumivel', quantidade: 2, suporte: { restaura: { fixo: 100, energias: ['mana'] }, alvos: 'si', acao: 'nenhuma' }, ...extra });
const avisos = [];
const montar = (inventario) => {
    avisos.length = 0;
    useStore.setState({ minhaFicha: fichaBase(inventario), meuNome: 'Heroi', personagens: {}, cenario: {}, isMestre: false, adicionarAviso: (t, tipo) => avisos.push({ t, tipo }) });
};
const abrir = () => fireEvent.click(document.querySelector('button.btn-neon, button[aria-expanded]') || screen.getAllByRole('button')[0]);
const inv = () => useStore.getState().minhaFicha.inventario;

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => cleanup());

describe('SuporteEditor com Consumivel', () => {
    it('sem seletor de modo (Como funciona) e com campos de energia', () => {
        montar([poçao()]);
        render(<SuporteEditor colecao="inventario" itemId="p1" />);
        abrir();
        expect(screen.queryByLabelText('Como funciona')).toBeNull();
        expect(screen.getByLabelText('Energia fixa')).toBeTruthy();
        expect(screen.getByLabelText('Recupera Mana').checked).toBe(true);
    });
    it('item nao consumivel mantem o seletor de modo', () => {
        montar([poçao({ tipo: 'arma' })]);
        render(<SuporteEditor colecao="inventario" itemId="p1" />);
        abrir();
        expect(screen.getByLabelText('Como funciona')).toBeTruthy();
    });
    it('botao Usar mostra quantas restam e gasta 1 ao usar', () => {
        montar([poçao()]);
        render(<SuporteEditor colecao="inventario" itemId="p1" />);
        abrir();
        const btn = screen.getByText(/Usar Pocao Azul/);
        expect(btn.textContent).toContain('(restam 2)');
        fireEvent.click(btn);
        expect(inv()[0].quantidade).toBe(1);
        expect(useStore.getState().minhaFicha.mana.atual).toBe(100 * 1000);
        expect(screen.getByText(/Usar Pocao Azul/).textContent).toContain('(restam 1)');
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
        expect(avisos.some(a => a.tipo === 'info' && /recuperou 100 de Mana/.test(a.t))).toBe(true);
    });
    it('quantidade ausente = 1: usa e fica 0 com botao desabilitado', () => {
        const p = poçao(); delete p.quantidade;
        montar([p]);
        render(<SuporteEditor colecao="inventario" itemId="p1" />);
        abrir();
        expect(screen.getByText(/Usar Pocao Azul/).textContent).toContain('(restam 1)');
        fireEvent.click(screen.getByText(/Usar Pocao Azul/));
        expect(inv()[0].quantidade).toBe(0);
        const btn = screen.getByText(/Usar Pocao Azul/);
        expect(btn.disabled).toBe(true);
        expect(btn.textContent).toContain('(restam 0)');
    });
    it.each([[0], ['0'], [-4], ['abc']])('quantidade %p: botao desabilitado e clicar nao aplica nada', (q) => {
        montar([poçao({ quantidade: q })]);
        render(<SuporteEditor colecao="inventario" itemId="p1" />);
        abrir();
        const btn = screen.getByText(/Usar Pocao Azul/);
        expect(btn.disabled).toBe(true);
        fireEvent.click(btn);
        expect(useStore.getState().minhaFicha.mana.atual).toBe(0);
        expect(sync.enviarParaFeed).not.toHaveBeenCalled();
    });
    it('quantidade em texto "3" e decimal 2.7 contam como 3 e 2', () => {
        montar([poçao({ quantidade: '3' })]);
        const { unmount } = render(<SuporteEditor colecao="inventario" itemId="p1" />);
        abrir();
        expect(screen.getByText(/Usar Pocao Azul/).textContent).toContain('(restam 3)');
        unmount();
        montar([poçao({ quantidade: 2.7 })]);
        render(<SuporteEditor colecao="inventario" itemId="p1" />);
        abrir();
        expect(screen.getByText(/Usar Pocao Azul/).textContent).toContain('(restam 2)');
    });
    it('consumivel gravado passivo e equipado aparece como uso ativo (com botao Usar)', () => {
        montar([poçao({ equipado: true, suporte: { modo: 'passivo', buffs: [{ atributo: 'forca', propriedade: 'base', valor: 3 }] } })]);
        render(<SuporteEditor colecao="inventario" itemId="p1" />);
        abrir();
        expect(screen.getByText(/Usar Pocao Azul/)).toBeTruthy();
        expect(screen.queryByText(/Passivo:/)).toBeNull();
    });
    it('item sem suporte (nem configurado): sem botao Usar, so o editor', () => {
        montar([poçao({ suporte: undefined })]);
        render(<SuporteEditor colecao="inventario" itemId="p1" />);
        abrir();
        expect(screen.queryByText(/Usar Pocao Azul/)).toBeNull();
        expect(screen.getByLabelText('Energia fixa').value).toBe('0');
    });
    it('item inexistente na ficha: nao renderiza nada', () => {
        montar([]);
        const { container } = render(<SuporteEditor colecao="inventario" itemId="p1" />);
        expect(container.innerHTML).toBe('');
    });
});

describe('SuporteEditor: editar e salvar restaura', () => {
    it('configura energia (dados, fixo, %, energias) e salva normalizado', () => {
        montar([poçao({ suporte: undefined })]);
        render(<SuporteEditor colecao="inventario" itemId="p1" />);
        abrir();
        fireEvent.change(screen.getByLabelText('Quantidade de dados da energia'), { target: { value: '2' } });
        fireEvent.change(screen.getByLabelText('Faces dos dados da energia'), { target: { value: '10' } });
        fireEvent.change(screen.getByLabelText('Energia fixa'), { target: { value: '7' } });
        fireEvent.change(screen.getByLabelText('Energia em porcentagem do máximo'), { target: { value: '15' } });
        fireEvent.click(screen.getByLabelText('Recupera Chakra'));
        fireEvent.click(screen.getByLabelText('Recupera Corpo'));
        fireEvent.click(screen.getByText(/Salvar Cura\/Buffs/));
        expect(inv()[0].suporte.restaura).toEqual({ dadosQtd: 2, dadosFaces: 10, fixo: 7, perc: 15, energias: ['mana', 'aura'] });
        expect(avisos.at(-1)).toMatchObject({ tipo: 'info' });
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
    });
    it('formulario com restaura vazio e descartado: nada para salvar (aviso de alerta)', () => {
        montar([poçao({ suporte: undefined })]);
        render(<SuporteEditor colecao="inventario" itemId="p1" />);
        abrir();
        fireEvent.click(screen.getByText(/Salvar Cura\/Buffs/));
        expect(inv()[0].suporte).toBeUndefined();
        expect(avisos.at(-1).tipo).toBe('alerta');
        expect(avisos.at(-1).t).toMatch(/Energia/);
    });
    it('valor sem nenhuma energia marcada: nao salva', () => {
        montar([poçao({ suporte: undefined })]);
        render(<SuporteEditor colecao="inventario" itemId="p1" />);
        abrir();
        fireEvent.change(screen.getByLabelText('Energia fixa'), { target: { value: '50' } });
        ['Mana', 'Aura', 'Chakra', 'Corpo'].forEach(n => fireEvent.click(screen.getByLabelText(`Recupera ${n}`)));
        fireEvent.click(screen.getByText(/Salvar Cura\/Buffs/));
        expect(inv()[0].suporte).toBeUndefined();
    });
    it('compatibilidade: suporte so de cura salva sem a chave restaura', () => {
        montar([poçao({ suporte: undefined })]);
        render(<SuporteEditor colecao="inventario" itemId="p1" />);
        abrir();
        fireEvent.change(screen.getByLabelText('Cura fixa'), { target: { value: '30' } });
        fireEvent.click(screen.getByText(/Salvar Cura\/Buffs/));
        expect(inv()[0].suporte.cura.fixo).toBe(30);
        expect('restaura' in inv()[0].suporte).toBe(false);
    });
    it('modo passivo (nao consumivel) esconde os campos de energia', () => {
        montar([poçao({ tipo: 'arma' })]);
        render(<SuporteEditor colecao="inventario" itemId="p1" />);
        abrir();
        expect(screen.getByLabelText('Energia fixa')).toBeTruthy();
        fireEvent.change(screen.getByLabelText('Como funciona'), { target: { value: 'passivo' } });
        expect(screen.queryByLabelText('Energia fixa')).toBeNull();
    });
});
