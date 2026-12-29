import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import VantagensElementaisPainel from './VantagensElementaisPainel';
import useStore from '../../stores/useStore';
import { enviarParaFeed, salvarCamposPersonagem, salvarCenarioCompleto, salvarFichaSilencioso } from '../../services/firebase-sync';

// QA - Painel do Mestre: Modo Logia.
vi.mock('../../services/firebase-sync', async (o) => ({ ...(await o()), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(), enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn() }));

const base = useStore.getState();
const preparar = (logias, extra = {}) => useStore.setState({
    isMestre: true, meuNome: 'Mestre', minhaFicha: { poderes: [] }, adicionarAviso: vi.fn(),
    personagens: { Goblin: { isNPC: true, poderes: [] }, Vilao: { bio: { mesa: 'npc' } }, Heroi: { poderes: [] }, 'Sr_ Teste': { poderes: [] } },
    cenario: { ativa: 'c1', lista: { c1: { nome: 'Porto' } }, ...(logias ? { logias } : {}) }, ...extra,
});
const logias = () => useStore.getState().cenario.logias;
const liberar = (nome, el) => {
    fireEvent.change(screen.getByLabelText('Personagem do Modo Logia'), { target: { value: nome } });
    fireEvent.change(screen.getByLabelText('Elemento do Modo Logia'), { target: { value: el } });
    fireEvent.click(screen.getByRole('button', { name: /Liberar/ }));
};
const ligado = (n) => screen.getByRole('checkbox', { name: new RegExp(`Modo Logia de ${n} em .* ligado`) });
const retirar = (n) => fireEvent.click(screen.getByRole('button', { name: new RegExp(`Retirar o Modo Logia de ${n}`) }));

beforeEach(() => {
    vi.clearAllMocks(); useStore.setState(base, true);
    salvarCenarioCompleto.mockImplementation((c) => { useStore.getState().setCenario(c); return Promise.resolve(true); });
    salvarCamposPersonagem.mockImplementation((n, campos) => { useStore.setState(s => ({ personagens: { ...s.personagens, [n]: { ...s.personagens[n], ...campos } } })); return Promise.resolve(true); });
});
afterEach(() => cleanup());

describe('LogiasMestre', () => {
    it('jogador não vê', () => {
        preparar(null, { isMestre: false });
        expect(render(<VantagensElementaisPainel />).container.innerHTML).toBe('');
    });
    it('liberar jogador grava, preserva a Cena e anuncia; repetir fica desabilitado', () => {
        preparar();
        render(<VantagensElementaisPainel />);
        liberar('Heroi', 'fogo');
        expect(logias()).toEqual({ Heroi: ['fogo'] });
        expect(useStore.getState().cenario.lista.c1.nome).toBe('Porto');
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
        expect(enviarParaFeed.mock.calls[0][0].texto).toContain('Heroi');
        fireEvent.change(screen.getByLabelText('Elemento do Modo Logia'), { target: { value: 'fogo' } });
        expect(screen.getByRole('button', { name: /Liberar/ }).disabled).toBe(true);
    });
    it.each(['Goblin', 'Vilao'])('NPC %s: nunca anuncia; liga e desliga por salvarCamposPersonagem', (n) => {
        preparar();
        render(<VantagensElementaisPainel />);
        liberar(n, 'fogo');
        fireEvent.click(ligado(n));
        expect(salvarCamposPersonagem).toHaveBeenLastCalledWith(n, { logiaAtiva: 'fogo' });
        expect(ligado(n).checked).toBe(true);
        fireEvent.click(ligado(n));
        expect(salvarCamposPersonagem).toHaveBeenLastCalledWith(n, { logiaAtiva: null });
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('retirar desliga o que estava ligado', () => {
        preparar({ Goblin: ['fogo', 'agua'] });
        useStore.setState(s => ({ personagens: { ...s.personagens, Goblin: { isNPC: true, logiaAtiva: 'fogo' } } }));
        render(<VantagensElementaisPainel />);
        fireEvent.click(screen.getByRole('button', { name: /Retirar o Modo Logia de Goblin em .*Fogo/ }));
        expect(logias()).toEqual({ Goblin: ['agua'] });
        expect(salvarCamposPersonagem).toHaveBeenCalledWith('Goblin', { logiaAtiva: null });
        retirar('Goblin');
        expect(logias()).toEqual({});
        expect(screen.queryByRole('checkbox', { name: /Modo Logia de/ })).toBeNull();
    });
    it('o próprio: liga na minha ficha e salva', () => {
        preparar({ Mestre: ['raio'] });
        render(<VantagensElementaisPainel />);
        fireEvent.click(ligado('Mestre'));
        expect(useStore.getState().minhaFicha.logiaAtiva).toBe('raio');
        expect(salvarFichaSilencioso).toHaveBeenCalled();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        retirar('Mestre');
        expect(useStore.getState().minhaFicha.logiaAtiva).toBeNull();
    });
    it('falha de gravação avisa', async () => {
        preparar();
        salvarCenarioCompleto.mockImplementation(() => Promise.resolve(false));
        render(<VantagensElementaisPainel />);
        liberar('Goblin', 'fogo');
        await Promise.resolve(); await Promise.resolve();
        expect(useStore.getState().adicionarAviso).toHaveBeenCalled();
    });
    it('dados malformados não quebram o painel', () => {
        preparar({ Goblin: 'fogo', Heroi: { 0: 'agua', 1: 'nada' } });
        render(<VantagensElementaisPainel />);
        expect(screen.getAllByRole('checkbox', { name: /Modo Logia de/ })).toHaveLength(1);
    });
    it('Logia ligada aparece em "Detectados nas fichas"', () => {
        preparar({ Goblin: ['fogo'] });
        useStore.setState(s => ({ personagens: { ...s.personagens, Goblin: { isNPC: true, logiaAtiva: 'fogo' } } }));
        render(<VantagensElementaisPainel />);
        expect(screen.queryByLabelText('Detectados nas fichas')?.textContent || '').toContain('Goblin');
    });
});
