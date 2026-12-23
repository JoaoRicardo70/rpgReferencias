import React from 'react';
import { render, screen, cleanup, act, fireEvent, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import PoderesPanel from './PoderesPanel';
import useStore, { fichaPadrao } from '../../stores/useStore';
import { normalizarProposta } from '../../core/sextaFeiraCriacao';
import { separarHabilidadesDoPoder } from '../../core/migrarHabilidadesDoPoder';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    salvarFichaAlvoSilencioso: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(() => Promise.resolve()),
    iniciarSincronizacaoFichaAlvo: vi.fn(),
    pararSincronizacaoFichaAlvo: vi.fn(),
    uploadImagem: vi.fn(() => Promise.resolve('https://exemplo.com/img.png')),
    enviarParaFeed: vi.fn(),
}));

function semear(categoriaPai = 'habilidade') {
    const { objeto } = normalizarProposta('poder', {
        nome: 'Sharingan', categoria: categoriaPai, descricao: 'olho',
        habilidades: [{ nome: 'Genjutsu', tipo: 'acao', dano: { valor: '2d10' } }, { nome: 'Cópia Perfeita', tipo: 'passiva' }],
    });
    const ficha = JSON.parse(JSON.stringify(fichaPadrao));
    ficha.poderes = separarHabilidadesDoPoder({ ...objeto, id: 1, categoria: categoriaPai });
    useStore.setState({ minhaFicha: ficha, meuNome: 'Heroi', isMestre: false, pastasAbertasPoder: {}, rascunhosPoder: {}, poderEditandoId: null, destaqueSexta: null, personagens: {} });
    return ficha.poderes;
}
const cartaoPai = () => screen.getByRole('article', { name: 'Sharingan' });
const secoes = (nome) => screen.getByRole('group', { name: `Seções de ${nome}` });
const aba = (nome, rotulo) => within(secoes(nome)).getByRole('button', { name: new RegExp(rotulo) });
const painel = (art, nome) => art.querySelector(`:scope > section[aria-label="${nome}"]`);
const oculto = (el) => el.classList.contains('gp-painel--oculto');

beforeEach(() => { vi.clearAllMocks(); vi.spyOn(window, 'confirm').mockReturnValue(true); vi.spyOn(window, 'alert').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('PoderesLista - habilidades dentro do cartão', () => {
    it('as filhas não aparecem como cartões soltos; ficam na seção do pai', () => {
        semear();
        render(<PoderesPanel />);
        expect(screen.getAllByRole('article')).toHaveLength(1);
        const hab = painel(cartaoPai(), 'Habilidades de dentro');
        expect(within(hab).getByRole('button', { name: /^Genjutsu$/ })).toBeTruthy();
        expect(within(hab).getByRole('button', { name: /^Cópia Perfeita$/ })).toBeTruthy();
    });
    it('pai de outra categoria: a aba Habilidades não mostra as filhas soltas', () => {
        semear('poder');
        render(<PoderesPanel />);
        expect(screen.queryAllByRole('article')).toHaveLength(0);
        expect(screen.queryByText(/Genjutsu/)).toBeNull();
    });
    it('botões de seção alternam aria-pressed e o painel visível', () => {
        semear();
        render(<PoderesPanel />);
        expect(aba('Sharingan', 'Resumo').getAttribute('aria-pressed')).toBe('true');
        fireEvent.click(aba('Sharingan', 'Habilidades'));
        expect(aba('Sharingan', 'Habilidades').getAttribute('aria-pressed')).toBe('true');
        expect(aba('Sharingan', 'Resumo').getAttribute('aria-pressed')).toBe('false');
        expect(oculto(painel(cartaoPai(), 'Habilidades de dentro'))).toBe(false);
        expect(oculto(painel(cartaoPai(), 'Resumo'))).toBe(true);
    });
    it('clicar no nome abre o cartão completo com Reescrever/Rasgar e fecha de novo', () => {
        semear();
        render(<PoderesPanel />);
        fireEvent.click(aba('Sharingan', 'Habilidades'));
        const nome = () => within(painel(cartaoPai(), 'Habilidades de dentro')).getByRole('button', { name: /^Genjutsu$/ });
        fireEvent.click(nome());
        expect(nome().getAttribute('aria-expanded')).toBe('true');
        const dentro = screen.getByRole('article', { name: 'Genjutsu' });
        fireEvent.click(aba('Genjutsu', 'Gerenciar'));
        const g = painel(dentro, 'Gerenciar');
        expect(oculto(g)).toBe(false);
        expect(within(g).getByRole('button', { name: 'Reescrever' })).toBeTruthy();
        expect(within(g).getByRole('button', { name: 'Rasgar' })).toBeTruthy();
        fireEvent.click(nome());
        expect(screen.queryByRole('article', { name: 'Genjutsu' })).toBeNull();
    });
    it('destaque numa filha abre a seção Habilidades do pai e expande a filha', () => {
        const poderes = semear('forma');
        render(<PoderesPanel />);
        expect(screen.queryByRole('article', { name: 'Sharingan' })).toBeNull();
        const id = poderes.find(p => p.nome === 'Genjutsu').id;
        act(() => useStore.getState().setDestaqueSexta({ campo: 'poderes', id, em: Date.now() }));
        expect(aba('Sharingan', 'Habilidades').getAttribute('aria-pressed')).toBe('true');
        const filho = screen.getByRole('article', { name: 'Genjutsu' });
        expect(filho.classList.contains('destaque-sexta')).toBe(true);
        expect(cartaoPai().classList.contains('destaque-sexta')).toBe(false);
    });
});
