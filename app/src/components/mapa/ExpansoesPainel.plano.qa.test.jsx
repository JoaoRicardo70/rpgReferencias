import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import useStore from '../../stores/useStore';
import ExpansoesPainel from './ExpansoesPainel';
import { alterarExpansaoAtiva, marcarNoPlano } from '../../services/expansaoAcoes';

// QA - etapa 5: painel de Expansoes com plano (Alma).

vi.mock('../../services/expansaoAcoes', () => ({
    tentarAtravessar: vi.fn(() => ({ sucesso: false })),
    golpearABarreira: vi.fn(() => Promise.resolve(true)),
    liberarNaExpansao: vi.fn(() => Promise.resolve({ ok: true })),
    desfazerExpansao: vi.fn(() => Promise.resolve(true)),
    pedirTentativa: vi.fn(() => Promise.resolve(true)),
    resolverTentativa: vi.fn(() => Promise.resolve(null)),
    apagarTentativa: vi.fn(() => Promise.resolve(true)),
    alterarExpansaoAtiva: vi.fn(),
    marcarNoPlano: vi.fn(() => Promise.resolve(true)),
}));

const poder = (ativaExtra = {}, cfg = {}) => ({
    id: 'e1', nome: 'Alma', categoria: 'expansao', ativa: true, expansao: { tipo: 'especial', ...cfg },
    expansaoAtiva: { cenaId: 'c1', x: 10, y: 10, z: 0, raio: 5, em: 1, plano: 'e1|1', isolados: ['Chefe', 'Vilao'], ...ativaExtra },
});
const ficha = (x, y, extra = {}) => ({ bio: {}, poderes: [], posicoes: { c1: { x, y, z: 0 } }, ...extra });
const chefe = (ativaExtra, cfg) => ficha(10, 10, { isNPC: true, poderes: [poder(ativaExtra, cfg)] });
const base = () => ({ Chefe: chefe(), Vilao: ficha(10, 11, { isNPC: true }), Aliado: ficha(50, 50), Totem: ficha(10, 10, { isNPC: true, totemDe: 'Chefe' }) });

function preparar({ nome = 'Aliado', minha, personagens = base(), isMestre = false } = {}) {
    useStore.setState({ meuNome: nome, minhaFicha: minha || ficha(14, 10), personagens, isMestre, atorCombate: null, cenario: { ativa: 'c1' }, avisosAcao: [] });
}
// alterarExpansaoAtiva simulado: aplica `mutar` numa copia e devolve ok.
function simularAlterar(ok = true, inicial) {
    const reg = { ativa: JSON.parse(JSON.stringify(inicial || poder().expansaoAtiva)) };
    alterarExpansaoAtiva.mockImplementation(async (dono, id, mutar) => { if (!ok) return { ok: false }; mutar(reg.ativa); return { ok: true }; });
    return reg;
}

beforeEach(() => { vi.clearAllMocks(); window.confirm = vi.fn(() => true); });
afterEach(() => cleanup());

describe('Painel: plano visivel para todos', () => {
    it('jogador comum ve "No plano: ..." e nenhum controle do Mestre', () => {
        preparar();
        render(<ExpansoesPainel />);
        expect(screen.getByText(/No plano: Chefe, Vilao\./)).toBeTruthy();
        expect(screen.queryByRole('button', { name: /Tirar/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /^Levar$/ })).toBeNull();
        expect(screen.queryByLabelText('Levar para o plano')).toBeNull();
    });
    it('lista vazia mostra "ninguém"', () => {
        preparar({ personagens: { Chefe: chefe({ isolados: [] }) } });
        render(<ExpansoesPainel />);
        expect(screen.getByText(/No plano: ninguém\./)).toBeTruthy();
    });
    it('Expansao sem plano (Fechada) nao mostra o bloco de plano', () => {
        preparar({ personagens: { Chefe: chefe({ plano: undefined, isolados: undefined, barreira: { dentro: { max: 9, atual: 9 }, fora: { max: 9, atual: 9 }, invertida: false } }, { tipo: 'fechada' }) } });
        render(<ExpansoesPainel />);
        expect(screen.queryByText(/No plano/)).toBeNull();
    });
    it('Especial nao mostra Tentar sair/entrar nem Golpear mesmo na borda', () => {
        preparar({ minha: ficha(15, 10) });
        render(<ExpansoesPainel />);
        expect(screen.queryByRole('button', { name: /Tentar/ })).toBeNull();
        expect(screen.queryByRole('button', { name: /Golpear/ })).toBeNull();
    });
});

describe('Painel: Mestre', () => {
    const mestre = () => preparar({ nome: 'Mestre', minha: ficha(30, 30), isMestre: true });
    it('ve "Tirar" para cada isolado menos o dono, e o seletor Levar sem isolados nem Totem', () => {
        mestre();
        render(<ExpansoesPainel />);
        expect(screen.getByRole('button', { name: 'Tirar Vilao' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Tirar Chefe' })).toBeNull();
        const sel = screen.getByLabelText('Levar para o plano');
        const opts = [...sel.querySelectorAll('option')].map(o => o.value).filter(Boolean);
        expect(opts).toContain('Aliado');
        expect(opts).not.toContain('Vilao');
        expect(opts).not.toContain('Chefe');
        expect(opts).not.toContain('Totem');
    });
    it('"Liberar" fica oculto na Especial, mas "Desfazer" continua', () => {
        mestre();
        render(<ExpansoesPainel />);
        expect(screen.queryByLabelText('Personagem a liberar')).toBeNull();
        expect(screen.queryByRole('button', { name: /^Liberar$/ })).toBeNull();
        expect(screen.getByRole('button', { name: 'Desfazer' })).toBeTruthy();
    });
    it('"Liberar" continua existindo em Expansao sem plano (controle)', () => {
        preparar({ nome: 'Mestre', minha: ficha(30, 30), isMestre: true, personagens: { Chefe: chefe({ plano: undefined, isolados: undefined, barreira: { dentro: { max: 9, atual: 9 }, fora: { max: 9, atual: 9 }, invertida: false } }, { tipo: 'fechada' }) } });
        render(<ExpansoesPainel />);
        expect(screen.getByLabelText('Personagem a liberar')).toBeTruthy();
    });
    it('Tirar: atualiza isolados PRIMEIRO e depois limpa a marca com a chave do plano', async () => {
        mestre();
        const reg = simularAlterar();
        render(<ExpansoesPainel />);
        fireEvent.click(screen.getByRole('button', { name: 'Tirar Vilao' }));
        await waitFor(() => expect(marcarNoPlano).toHaveBeenCalled());
        expect(alterarExpansaoAtiva).toHaveBeenCalledWith('Chefe', 'e1', expect.any(Function));
        expect(reg.ativa.isolados).toEqual(['Chefe']);
        expect(marcarNoPlano).toHaveBeenCalledWith('Vilao', null, 'e1|1');
        expect(alterarExpansaoAtiva.mock.invocationCallOrder[0]).toBeLessThan(marcarNoPlano.mock.invocationCallOrder[0]);
    });
    it('Levar: escolhe no seletor, adiciona aos isolados e poe a marca', async () => {
        mestre();
        const reg = simularAlterar();
        render(<ExpansoesPainel />);
        const btn = screen.getByRole('button', { name: 'Levar' });
        expect(btn.disabled).toBe(true);
        fireEvent.change(screen.getByLabelText('Levar para o plano'), { target: { value: 'Aliado' } });
        expect(screen.getByRole('button', { name: 'Levar' }).disabled).toBe(false);
        fireEvent.click(screen.getByRole('button', { name: 'Levar' }));
        await waitFor(() => expect(marcarNoPlano).toHaveBeenCalled());
        expect(reg.ativa.isolados).toEqual(['Chefe', 'Vilao', 'Aliado']);
        expect(marcarNoPlano).toHaveBeenCalledWith('Aliado', { chave: 'e1|1', dono: 'Chefe', nome: 'Alma' }, 'e1|1');
        expect(alterarExpansaoAtiva.mock.invocationCallOrder[0]).toBeLessThan(marcarNoPlano.mock.invocationCallOrder[0]);
        expect(screen.getByLabelText('Levar para o plano').value).toBe('');
    });
    it('Levar alguem ja na lista nao duplica', async () => {
        mestre();
        const reg = simularAlterar(true, { ...poder().expansaoAtiva, isolados: ['Chefe', 'Vilao', 'Aliado'] });
        reg.ativa.isolados = ['Chefe', 'Vilao', 'Aliado'];
        render(<ExpansoesPainel />);
        // Aliado so aparece no select porque o store ainda nao o lista; forca o caso pela lista simulada.
        fireEvent.change(screen.getByLabelText('Levar para o plano'), { target: { value: 'Aliado' } });
        fireEvent.click(screen.getByRole('button', { name: 'Levar' }));
        await waitFor(() => expect(marcarNoPlano).toHaveBeenCalled());
        expect(reg.ativa.isolados).toEqual(['Chefe', 'Vilao', 'Aliado']);
    });
    it('falha ao atualizar isolados: avisa, nao mexe na marca', async () => {
        mestre();
        simularAlterar(false);
        render(<ExpansoesPainel />);
        fireEvent.click(screen.getByRole('button', { name: 'Tirar Vilao' }));
        await waitFor(() => expect(useStore.getState().avisosAcao.length).toBe(1));
        expect(useStore.getState().avisosAcao[0].texto).toMatch(/Não foi possível tirar Vilao do plano/);
        expect(useStore.getState().avisosAcao[0].tipo).toBe('alerta');
        expect(marcarNoPlano).not.toHaveBeenCalled();
    });
    it('falha ao levar: texto "levar ... para o plano"', async () => {
        mestre();
        simularAlterar(false);
        render(<ExpansoesPainel />);
        fireEvent.change(screen.getByLabelText('Levar para o plano'), { target: { value: 'Aliado' } });
        fireEvent.click(screen.getByRole('button', { name: 'Levar' }));
        await waitFor(() => expect(useStore.getState().avisosAcao.length).toBe(1));
        expect(useStore.getState().avisosAcao[0].texto).toMatch(/Não foi possível levar Aliado para o plano/);
        expect(marcarNoPlano).not.toHaveBeenCalled();
    });
    it('Tirar com a marca que nao apagou: avisa para tentar de novo', async () => {
        mestre();
        simularAlterar();
        marcarNoPlano.mockResolvedValueOnce(false);
        render(<ExpansoesPainel />);
        fireEvent.click(screen.getByRole('button', { name: 'Tirar Vilao' }));
        await waitFor(() => expect(useStore.getState().avisosAcao.length).toBe(1));
        expect(useStore.getState().avisosAcao[0].texto).toMatch(/marca de plano de Vilao não foi apagada/);
    });
    it('Levar com marca que falhou nao mostra o aviso de "nao apagada"', async () => {
        mestre();
        simularAlterar();
        marcarNoPlano.mockResolvedValueOnce(false);
        render(<ExpansoesPainel />);
        fireEvent.change(screen.getByLabelText('Levar para o plano'), { target: { value: 'Aliado' } });
        fireEvent.click(screen.getByRole('button', { name: 'Levar' }));
        await waitFor(() => expect(marcarNoPlano).toHaveBeenCalled());
        await Promise.resolve();
        expect(useStore.getState().avisosAcao).toHaveLength(0);
    });
});
