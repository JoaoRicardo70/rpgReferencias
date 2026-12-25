import React from 'react';
import { render, cleanup, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn(), salvarCenarioCompleto: vi.fn(() => Promise.resolve(true)),
    salvarFichaAlvoSilencioso: vi.fn(), salvarFichaAlvoImediato: vi.fn(), salvarFirebaseImediato: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));

import ConcentrarSentidos from './ConcentrarSentidos';
import useStore from '../../stores/useStore';
import { salvarFichaSilencioso } from '../../services/firebase-sync';

const ficha = (extras) => ({
    poderes: [{ id: 'd', nome: 'Sexto', ativa: true, maestria: 10, efeitos: [{ atributo: 'detectar_ilusao', propriedade: 'base', valor: 5 }] }],
    passivas: [{ nome: 'Calma', efeitos: extras.map(atributo => ({ atributo, propriedade: 'base', valor: 1 })) }], inventario: [],
    acoes: { padrao: { atual: 2, max: 2, extra: 0 }, bonus: { atual: 2, max: 2, extra: 0 }, reacao: { atual: 2, max: 2, extra: 0 } },
});
const montar = (extras) => { useStore.setState({ meuNome: 'Heroi', minhaFicha: ficha(extras), personagens: {}, cenario: {}, adicionarAviso: vi.fn() }); return render(<ConcentrarSentidos />); };
const rotulo = (c) => c.querySelector('.segurar-acao-contagem').textContent;
const restam = () => { const a = useStore.getState().minhaFicha.acoes; return [a.padrao.atual, a.bonus.atual]; };
beforeEach(() => { vi.clearAllMocks(); window.confirm = vi.fn(() => true); });
afterEach(() => cleanup());

describe('ConcentrarSentidos - rótulo e custo', () => {
    it.each([
        ['padrão', [], 'Ação', [1, 2], 1],
        ['bônus', ['concentrar_bonus'], 'Ação Bônus', [2, 1], 1],
        ['livre', ['concentrar_livre'], 'Ação Livre', [2, 2], 0],
        ['os dois', ['concentrar_bonus', 'concentrar_livre'], 'Ação Livre', [2, 2], 0],
    ])('%s', async (_, extras, texto, sobra, gravacoes) => {
        const { container } = montar(extras);
        expect(rotulo(container)).toBe(texto);
        await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Concentrar/ })); });
        expect(restam()).toEqual(sobra);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(gravacoes);
    });
});
