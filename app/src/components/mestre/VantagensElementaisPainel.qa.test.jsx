import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import VantagensElementaisPainel from './VantagensElementaisPainel';
import AlvoDaReducao from '../shared/AlvoDaReducao';
import useStore from '../../stores/useStore';
import { salvarCenarioCompleto } from '../../services/firebase-sync';

// QA - Painel do Mestre: Vantagens Elementais.

vi.mock('../../services/firebase-sync', async (importOriginal) => ({ ...(await importOriginal()), salvarCenarioCompleto: vi.fn() }));

const base = useStore.getState();
const preparar = (vantagens, extra = {}) => useStore.setState({
    isMestre: true, meuNome: 'Mestre', minhaFicha: { poderes: [] }, personagens: { Goblin: { poderes: [] }, Heroi: { poderes: [{ id: 'p', nome: 'Manto', ativa: true, vertente: 'Elemental', elemento: 'Fogo' }] } },
    cenario: { ativa: 'c1', lista: { c1: { nome: 'Porto' } }, ...(vantagens ? { vantagensElementais: vantagens } : {}) }, adicionarAviso: vi.fn(), ...extra,
});
const v = () => useStore.getState().cenario.vantagensElementais;
const campo = (r) => screen.getByLabelText(new RegExp(r));
const escolher = (rotulo, valor) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value: valor } });

beforeEach(() => {
    vi.clearAllMocks(); useStore.setState(base, true);
    salvarCenarioCompleto.mockImplementation((c) => { useStore.getState().setCenario(c); return Promise.resolve(true); });
});
afterEach(() => cleanup());

describe('VantagensElementaisPainel', () => {
    it('jogador não vê nada', () => {
        preparar(null, { isMestre: false });
        expect(render(<VantagensElementaisPainel />).container.innerHTML).toBe('');
    });
    it('visível (glass-panel ativo) e lista o que foi detectado nas fichas', () => {
        preparar();
        const { container } = render(<VantagensElementaisPainel />);
        expect(container.querySelector('details').className).toContain('ativo');
        expect(screen.getByLabelText('Detectados nas fichas').textContent).toBe('Heroi: Fogo (Manto)');
    });
    it('ligar/desligar grava e preserva o resto da Cena', () => {
        preparar();
        render(<VantagensElementaisPainel />);
        fireEvent.click(screen.getByLabelText('Ligadas'));
        expect(v().ligado).toBe(false);
        expect(useStore.getState().cenario.lista.c1.nome).toBe('Porto');
        expect(screen.getByText(/\(desligadas\)/)).toBeTruthy();
        fireEvent.click(screen.getByLabelText('Ligadas'));
        expect(v().ligado).toBe(true);
    });
    it('porcentagens: gravam no blur/Enter, limitadas a 0-100', () => {
        preparar();
        render(<VantagensElementaisPainel />);
        const emSi = campo('Elemento no alvo');
        fireEvent.change(emSi, { target: { value: '300' } });
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
        fireEvent.blur(emSi);
        expect(v().emSi).toBe(100);
        const volta = campo('Só em volta');
        fireEvent.change(volta, { target: { value: '-20' } });
        fireEvent.keyDown(volta, { key: 'Enter' });
        expect(v().emVolta).toBe(0);
        fireEvent.click(screen.getByRole('button', { name: 'Voltar ao padrão' }));
        expect(v()).toMatchObject({ emSi: 50, emVolta: 25 });
    });
    it('campo vazio mantém o valor sem gravar', () => {
        preparar();
        render(<VantagensElementaisPainel />);
        const emSi = campo('Elemento no alvo');
        fireEvent.change(emSi, { target: { value: '' } });
        fireEvent.blur(emSi);
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
        expect(emSi.value).toBe('50');
    });
    it('marcar grava; repetir o mesmo elemento substitui; tirar remove', () => {
        preparar();
        render(<VantagensElementaisPainel />);
        const botao = screen.getByRole('button', { name: '+ Marcar' });
        expect(botao.disabled).toBe(true);
        escolher('Personagem da marca', 'Goblin');
        escolher('Elemento da marca', 'agua verdadeira');
        fireEvent.click(botao);
        expect(v().marcas).toHaveLength(1);
        expect(v().marcas[0]).toMatchObject({ nome: 'Goblin', elemento: 'agua verdadeira', onde: 'si' });
        escolher('Elemento da marca', 'agua verdadeira');
        escolher('Onde está o elemento', 'volta');
        fireEvent.click(botao);
        expect(v().marcas).toHaveLength(1);
        expect(v().marcas[0].onde).toBe('volta');
        fireEvent.click(screen.getByRole('button', { name: 'Tirar Água Verdadeira de Goblin' }));
        expect(v().marcas).toEqual([]);
    });
    it('não oferece Cinético, Kekkei nem Vida/Morte/Vazio', () => {
        preparar();
        render(<VantagensElementaisPainel />);
        const valores = [...screen.getByLabelText('Elemento da marca').querySelectorAll('option')].map(o => o.value);
        ['fisico', 'madeira', 'velocidade', 'vida', 'morte', 'vazio'].forEach(e => expect(valores).not.toContain(e));
        ['fogo', 'fogo verdadeiro', 'vacuo', 'luz', 'destruicao'].forEach(e => expect(valores).toContain(e));
        // Sem desvantagem, um Éter/Caos/Cosmos no alvo não muda golpe nenhum: não serve de marca.
        ['ether', 'caos', 'cosmos'].forEach(e => expect(valores).not.toContain(e));
    });
    it('marcas vindas como objeto (Firebase) aparecem; cenario nulo não quebra', () => {
        preparar({ marcas: { a: { id: 'x', nome: 'Goblin', elemento: 'fogo', onde: 'si' } } });
        render(<VantagensElementaisPainel />);
        expect(screen.getByRole('button', { name: 'Tirar Fogo de Goblin' })).toBeTruthy();
        cleanup();
        useStore.setState({ cenario: null, personagens: null, minhaFicha: null });
        expect(() => render(<VantagensElementaisPainel />)).not.toThrow();
    });
    it('falha do servidor avisa o Mestre', async () => {
        preparar();
        const aviso = useStore.getState().adicionarAviso;
        salvarCenarioCompleto.mockResolvedValue(false);
        render(<VantagensElementaisPainel />);
        fireEvent.click(screen.getByLabelText('Ligadas'));
        await Promise.resolve(); await Promise.resolve();
        expect(aviso).toHaveBeenCalledWith(expect.stringContaining('vantagens elementais'), 'alerta');
    });
});

describe('AlvoDaReducao no elemento_no_corpo', () => {
    it('pede um elemento', () => {
        const onChange = vi.fn();
        render(<AlvoDaReducao atributo="elemento_no_corpo" valor="" onChange={onChange} />);
        const s = screen.getByLabelText('Em qual elemento o personagem fica envolto');
        expect(s.querySelector('option').textContent).toBe('Escolha o elemento');
        fireEvent.change(s, { target: { value: 'fogo' } });
        expect(onChange).toHaveBeenCalledWith('fogo');
    });
});
