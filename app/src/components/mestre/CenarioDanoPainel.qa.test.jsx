import React from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import CenarioDanoPainel from './CenarioDanoPainel';
import useStore from '../../stores/useStore';
import { salvarCenarioCompleto } from '../../services/firebase-sync';
import { ELEMENTOS_OPCOES } from '../poderes/PoderesSubComponents';
import { ELEMENTOS_SISTEMA, chaveElemento } from '../../core/elementos';

vi.mock('../../services/firebase-sync', async (importOriginal) => ({ ...(await importOriginal()), salvarCenarioCompleto: vi.fn() }));

const base = useStore.getState();
const m = (extra = {}) => ({ id: 'a', nome: 'Chuva', alvo: 'todos', bonus: 25, ligado: true, ...extra });
const preparar = (lista, extra = {}) => useStore.setState({ isMestre: true, cenario: { ativa: 'c2', lista: { c1: { nome: 'Outra' }, c2: { nome: 'Porto', modificadoresDano: lista } } }, ...extra });
const mods = () => useStore.getState().cenario.lista.c2.modificadoresDano;

beforeEach(() => {
    vi.clearAllMocks(); useStore.setState(base, true);
    // imita o eco local do listener do Firebase
    salvarCenarioCompleto.mockImplementation((c) => { useStore.getState().setCenario(c); return Promise.resolve(true); });
});
afterEach(() => cleanup());

describe('CenarioDanoPainel', () => {
    it('nao-Mestre nao renderiza nada', () => {
        preparar([m()], { isMestre: false });
        expect(render(<CenarioDanoPainel />).container.innerHTML).toBe('');
    });
    it('glass-panel com "ativo" (visivel) e contagem dos ligados', () => {
        preparar([m(), m({ id: 'b', ligado: false })]);
        const { container } = render(<CenarioDanoPainel />);
        expect(container.querySelector('details').className).toContain('ativo');
        expect(screen.getByText(/1 valendo/)).toBeTruthy();
    });
    it('adicionar grava na cena ATIVA sem tocar nas outras', () => {
        preparar([]);
        render(<CenarioDanoPainel />);
        fireEvent.click(screen.getByText('+ Modificador de cenário'));
        expect(mods()).toHaveLength(1);
        expect(mods()[0]).toMatchObject({ alvo: 'todos', bonus: 25, ligado: true });
        expect(useStore.getState().cenario.lista.c1.modificadoresDano).toBeUndefined();
    });
    it('nome e percentual so gravam ao sair do campo (ou Enter) e nao gravam sem mudanca', () => {
        preparar([m()]);
        render(<CenarioDanoPainel />);
        const nome = screen.getByLabelText('Nome do modificador 1');
        fireEvent.change(nome, { target: { value: 'Neblina' } });
        expect(salvarCenarioCompleto).not.toHaveBeenCalled();
        fireEvent.blur(nome);
        expect(mods()[0].nome).toBe('Neblina');
        fireEvent.blur(nome);
        expect(salvarCenarioCompleto).toHaveBeenCalledTimes(1);
        const pct = screen.getByLabelText('Percentual do modificador 1');
        fireEvent.change(pct, { target: { value: '-40' } });
        fireEvent.keyDown(pct, { key: 'Enter' });
        expect(mods()[0].bonus).toBe(-40);
    });
    it('limita o percentual a [-100, 1000]; vazio vira 0', () => {
        preparar([m()]);
        render(<CenarioDanoPainel />);
        const pct = () => screen.getByLabelText('Percentual do modificador 1');
        const por = (v) => { fireEvent.change(pct(), { target: { value: v } }); fireEvent.blur(pct()); };
        por('-500'); expect(mods()[0].bonus).toBe(-100);
        por('9999'); expect(mods()[0].bonus).toBe(1000);
        por(''); expect(mods()[0].bonus).toBe(0);
    });
    it('campo mostra o valor realmente gravado quando o limite devolve o valor anterior', () => {
        preparar([m({ bonus: 1000 })]);
        render(<CenarioDanoPainel />);
        const pct = screen.getByLabelText('Percentual do modificador 1');
        fireEvent.change(pct, { target: { value: '5000' } }); fireEvent.blur(pct);
        expect(mods()[0].bonus).toBe(1000);
        expect(screen.getByLabelText('Percentual do modificador 1').value).toBe('1000');
    });
    it('ligar/desligar, trocar alvo e remover', () => {
        preparar([m()]);
        render(<CenarioDanoPainel />);
        fireEvent.click(screen.getByLabelText('Ligar o modificador 1'));
        expect(mods()[0].ligado).toBe(false);
        fireEvent.change(screen.getByLabelText('Contra o que vale o modificador 1'), { target: { value: 'dano:cortante' } });
        expect(mods()[0].alvo).toBe('dano:cortante');
        fireEvent.click(screen.getByLabelText('Remover o modificador 1'));
        expect(mods()).toEqual([]);
    });
    it('limite de 12 esconde o botao', () => {
        preparar(Array.from({ length: 12 }, (_, i) => m({ id: 'i' + i })));
        render(<CenarioDanoPainel />);
        expect(screen.queryByText('+ Modificador de cenário')).toBeNull();
    });
    it('falha de gravacao avisa', async () => {
        const adicionarAviso = vi.fn();
        preparar([], { adicionarAviso });
        salvarCenarioCompleto.mockImplementation(() => Promise.resolve(false));
        render(<CenarioDanoPainel />);
        await act(async () => { fireEvent.click(screen.getByText('+ Modificador de cenário')); });
        expect(adicionarAviso).toHaveBeenCalledWith(expect.stringContaining('Não foi possível'), 'alerta');
    });
    it('todo elemento do sistema (menos o fisico) tem opcao de alvo que casa por chaveElemento', () => {
        const chaves = new Set(ELEMENTOS_OPCOES.flatMap(g => g.opcoes).map(chaveElemento));
        const faltam = ELEMENTOS_SISTEMA.filter(e => e.id !== 'fisico' && !chaves.has(chaveElemento(e.id))).map(e => e.id);
        expect(faltam).toEqual([]);
    });
});
