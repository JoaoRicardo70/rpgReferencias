import React from 'react';
import { render, cleanup, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ReacaoPrompt from './ReacaoPrompt';
import useStore from '../../stores/useStore';
import { enviarParaFeed, salvarFirebaseImediato } from '../../services/firebase-sync';

// Reação padrão "Ajustar Poder": abre o ajuste (Dano em espera), confirma gastando a Reação, ou desiste sem gastar.
vi.mock('../../stores/useStore', async (importOriginal) => {
    const actual = await importOriginal();
    return { ...actual, default: vi.fn() };
});
vi.mock('../../services/firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn() }));

let state; let ficha;
const acoes = (r) => ({ padrao: { max: 2, atual: 2, extra: 0 }, bonus: { max: 2, atual: 2, extra: 0 }, reacao: { max: 2, atual: r, extra: 0 } });
const acerto = (over = {}) => ({ tipo: 'acerto', nome: 'Vilao', ts: Date.now(), alvosArea: [{ nome: 'Heroi', acertou: true }], ...over });

function montar({ feed = [], reacoes = 2, meuNome = 'Heroi', combate = {} } = {}) {
    ficha = { poderes: [], ataquesElementais: [], acoes: acoes(reacoes), combate };
    state = {
        feedCombate: feed, meuNome, minhaFicha: ficha, personagens: {}, setAbaAtiva: vi.fn(),
        updateFicha: vi.fn((cb) => cb(ficha)), adicionarAviso: vi.fn(),
    };
    useStore.mockImplementation((sel) => (typeof sel === 'function' ? sel(state) : state));
    return render(<ReacaoPrompt />);
}
const opcaoAjustar = () => screen.getByText('Ajustar Poder Calculado').closest('label').querySelector('input');

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => cleanup());

describe('Reação padrão: Ajustar Poder Calculado', () => {
    it('é oferecida a todos quando o ataque acerta o próprio defensor', () => {
        montar({ feed: [acerto()] });
        expect(opcaoAjustar()).toBeTruthy();
    });

    it('não é oferecida quando o ataque erra', () => {
        montar({ feed: [acerto({ alvosArea: [{ nome: 'Heroi', acertou: false }] })] });
        expect(screen.queryByText('Ajustar Poder Calculado')).toBeNull();
    });

    it('escolher e REAGIR abre o ajuste (Dano em espera) sem gastar a Reação ainda', () => {
        montar({ feed: [acerto()] });
        fireEvent.click(opcaoAjustar());
        fireEvent.click(screen.getByText(/REAGIR/));
        expect(ficha.combate.ajustePoderReacao).toMatchObject({ estado: 'ajustando', atacante: 'Vilao' });
        expect(ficha.acoes.reacao.atual).toBe(2);
        expect(enviarParaFeed.mock.calls[0][0].texto).toMatch(/está ajustando o Poder Calculado/);
        expect(ficha.combate.reacoesPendentes || []).toHaveLength(0);
        expect(salvarFirebaseImediato).toHaveBeenCalled();
    });

    it('com o ajuste em andamento a barra aparece e Confirmar gasta 1 Reação e libera o Dano', () => {
        montar({ combate: { ajustePoderReacao: { estado: 'ajustando', atacante: 'Vilao', poderInicial: 10 } } });
        expect(screen.getByRole('region', { name: /Ajustar Poder/ })).toBeTruthy();
        fireEvent.click(screen.getByText(/Confirmar este Poder/));
        expect(ficha.combate.ajustePoderReacao.estado).toBe('confirmado');
        expect(ficha.acoes.reacao.atual).toBe(1);
        const feed = enviarParaFeed.mock.calls[0][0];
        expect(feed.texto).toMatch(/confirmou o ajuste de Poder/);
        expect(feed.texto).not.toMatch(/\d{3}/);
        expect(feed.textoMestre).toMatch(/Poder Calculado confirmado/);
    });

    it('Desistir apaga o ajuste sem gastar a Reação', () => {
        montar({ combate: { ajustePoderReacao: { estado: 'ajustando', atacante: 'Vilao' } } });
        fireEvent.click(screen.getByText(/Desistir/));
        expect(ficha.combate.ajustePoderReacao).toBeUndefined();
        expect(ficha.acoes.reacao.atual).toBe(2);
    });

    it('sem Reação disponível não dá para confirmar (só desistir)', () => {
        montar({ reacoes: 0, combate: { ajustePoderReacao: { estado: 'ajustando', atacante: 'Vilao' } } });
        const botao = screen.getByText(/Confirmar este Poder/);
        expect(botao.disabled).toBe(true);
        fireEvent.click(botao);
        expect(ficha.combate.ajustePoderReacao.estado).toBe('ajustando');
        fireEvent.click(screen.getByText(/Desistir/));
        expect(ficha.combate.ajustePoderReacao).toBeUndefined();
    });

    it('já com ajuste em andamento, a opção não é oferecida de novo', () => {
        montar({ feed: [acerto()], combate: { ajustePoderReacao: { estado: 'ajustando', atacante: 'Outro' } } });
        expect(screen.queryByText('Ajustar Poder Calculado')).toBeNull();
    });
});
