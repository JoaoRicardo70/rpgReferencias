import React from 'react';
import { render, screen, cleanup, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn(),
    salvarFichaAlvoImediato: vi.fn(), iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));

import HabilidadesDoPoder from './HabilidadesDoPoder';
import { FichaAlvoProvider } from '../Ficha Def/FichaAlvoContext';
import useStore from '../../stores/useStore';
import * as sync from '../../services/firebase-sync';
import { FATOR_EXIBICAO_VITAIS } from '../../core/vitals';
import { getAcoesExibicao } from '../../core/acoes';

const F = FATOR_EXIBICAO_VITAIS;
const stat = (atual) => ({ base: 100000000, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual, regeneracao: 0 });
const hab = (extra = {}) => ({ id: 'h1', nome: 'Limbo', descricao: 'texto longo', tipo: 'livre', ...extra });
const ficha = (habs, extra = {}) => ({
    vida: stat(1), mana: stat(100 * F), aura: stat(100 * F), chakra: stat(100 * F), corpo: stat(100 * F),
    poderes: [{ id: 7, nome: 'Olho Rubro', categoria: 'ocular', ativa: true, ...(habs ? { habilidades: habs } : {}), ...extra }],
    inventario: [], passivas: [], combate: {},
    acoes: { padrao: { max: 2, atual: 2 }, bonus: { max: 2, atual: 2 }, reacao: { max: 2, atual: 2 } },
});
const preparar = (habs, extra) => useStore.setState({ minhaFicha: ficha(habs, extra), meuNome: 'Aria', personagens: {}, cenario: {}, isMestre: false });
const eu = () => useStore.getState().minhaFicha;
const usar = (nome = 'Limbo') => fireEvent.click(screen.getByRole('button', { name: `Usar ${nome}` }));
const feed = () => sync.enviarParaFeed.mock.calls.map(c => c[0]);
const status = () => screen.getByRole('status').textContent;
const digitar = (el, valor) => fireEvent.change(el, { target: { value: valor } });

beforeEach(() => { vi.clearAllMocks(); window.confirm = vi.fn(() => true); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); useStore.setState({ personagens: {}, cenario: {} }); });

describe('HabilidadesDoPoder - usar', () => {
    it('publica: feed sem privado, com dado, efeito e custo; estado gravado', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0);
        preparar([hab({ dados: '2d6+1', efeitoMesa: 'empurra o alvo', custo: { valor: 10, modo: 'fixo', energia: 'mana' }, usosMax: 2, recargaTurnos: 2 })]);
        render(<HabilidadesDoPoder poderId={7} />);
        usar();
        expect(feed()).toHaveLength(1);
        const e = feed()[0];
        expect(e).toMatchObject({ tipo: 'sistema', nome: 'SISTEMA' });
        expect('privado' in e).toBe(false);
        expect(e.texto).toContain('Aria usou Limbo (Olho Rubro)');
        expect(e.texto).toContain('2d6+1: 3');
        expect(e.texto).toContain('Mestre resolve: empurra o alvo');
        expect(e.texto).toContain('mana');
        expect(eu().mana.atual).toBe(90 * F);
        expect(eu().combate.usosPoderes.hab_7_h1.n).toBe(1);
        expect(eu().combate.recargasHab).toEqual({ hab_7_h1: 2 });
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
        expect(status()).toContain('Usada');
        expect(screen.getByText(/1\/2 usos/)).toBeTruthy();
    });
    it.each([
        ['secreta', { secreta: true }, false],
        ['Genjutsu', { genjutsu: { rank: 3, sentidos: ['visao'] } }, true],
    ])('%s: entrada privada para o Mestre', (_n, extra, genjutsu) => {
        preparar([hab(extra)]);
        render(<HabilidadesDoPoder poderId={7} />);
        usar();
        expect(feed()[0].privado).toBe(true);
        expect(feed()[0].rotuloPrivado).toContain('só o Mestre');
        expect(feed()[0].texto.includes('Ilusões')).toBe(genjutsu);
        expect(status()).toContain('só o Mestre foi avisado');
    });
    it('Poder desligado: avisa e nao gasta nada', () => {
        preparar([hab({ tipo: 'acao', usosMax: 1 })], { ativa: false });
        render(<HabilidadesDoPoder poderId={7} />);
        usar();
        expect(status()).toBe('Ative "Olho Rubro" primeiro.');
        expect(feed()).toHaveLength(0);
        expect(eu().acoes.padrao.atual).toBe(2);
        expect(eu().combate).toEqual({});
    });
    it('sem energia: nao gasta a Acao', () => {
        preparar([hab({ tipo: 'acao', custo: { valor: 5000, modo: 'fixo', energia: 'mana' } })]);
        render(<HabilidadesDoPoder poderId={7} />);
        usar();
        expect(status()).toBe('Sem mana para o custo.');
        expect(eu().acoes.padrao.atual).toBe(2);
    });
    it.each([['acao', 'padrao'], ['bonus', 'bonus'], ['reacao', 'reacao']])('tipo %s gasta a Acao %s', (tipo, chave) => {
        preparar([hab({ tipo })]);
        const antes = getAcoesExibicao(eu())[chave].atual;
        render(<HabilidadesDoPoder poderId={7} />);
        usar();
        expect(getAcoesExibicao(eu())[chave].atual).toBe(antes - 1);
    });
    it('sem Acao e cancelando a confirmacao: nada e gasto', () => {
        preparar([hab({ tipo: 'reacao', usosMax: 1 })]);
        useStore.setState(s => ({ minhaFicha: { ...s.minhaFicha, acoes: { ...s.minhaFicha.acoes, reacao: { max: 2, atual: 0 } } } }));
        window.confirm = vi.fn(() => false);
        render(<HabilidadesDoPoder poderId={7} />);
        usar();
        expect(window.confirm).toHaveBeenCalled();
        expect(feed()).toHaveLength(0);
        expect(eu().combate).toEqual({});
    });
    it('duplo clique usa uma vez; depois de 500ms usa de novo', () => {
        let agora = 10000;
        vi.spyOn(Date, 'now').mockImplementation(() => agora);
        preparar([hab({ usosMax: 5 })]);
        render(<HabilidadesDoPoder poderId={7} />);
        usar(); usar();
        expect(feed()).toHaveLength(1);
        agora += 600;
        usar();
        expect(feed()).toHaveLength(2);
        expect(eu().combate.usosPoderes.hab_7_h1.n).toBe(2);
    });
    it('passiva nao tem botao Usar; Poder inexistente nao renderiza', () => {
        preparar([hab({ tipo: 'passiva' })]);
        const { container, rerender } = render(<HabilidadesDoPoder poderId={7} />);
        expect(screen.queryByRole('button', { name: /^Usar/ })).toBeNull();
        rerender(<HabilidadesDoPoder poderId={999} />);
        expect(container.innerHTML).toBe('');
    });
});

describe('HabilidadesDoPoder - somenteUso (Mapa)', () => {
    const habs = [hab({ efeitoMesa: 'x' }), hab({ id: 'h2', nome: 'Eco', semPoderLigado: true }), hab({ id: 'h3', nome: 'Aura Fixa', tipo: 'passiva' })];
    it('Poder ligado: utilizaveis, sem editar/apagar/criar nem descricao', () => {
        preparar(habs);
        render(<HabilidadesDoPoder poderId={7} somenteUso />);
        expect(screen.getByRole('button', { name: 'Usar Limbo' })).toBeTruthy();
        expect(screen.getByRole('button', { name: 'Usar Eco' })).toBeTruthy();
        expect(screen.queryByText('Aura Fixa')).toBeNull();
        expect(screen.queryByRole('button', { name: /Editar|Apagar|\+ Habilidade/ })).toBeNull();
        expect(screen.queryByText('texto longo')).toBeNull();
    });
    it('Poder desligado: so as que dispensam ativar', () => {
        preparar(habs, { ativa: false });
        render(<HabilidadesDoPoder poderId={7} somenteUso />);
        expect(screen.queryByRole('button', { name: 'Usar Limbo' })).toBeNull();
        usar('Eco');
        expect(feed()).toHaveLength(1);
    });
    it('nada utilizavel: nao renderiza', () => {
        preparar([hab()], { ativa: false });
        const { container } = render(<HabilidadesDoPoder poderId={7} somenteUso />);
        expect(container.innerHTML).toBe('');
    });
});

describe('HabilidadesDoPoder - criar, editar e apagar', () => {
    const abrirNova = () => {
        fireEvent.click(screen.getByRole('button', { name: /Habilidades \(0\)/ }));
        fireEvent.click(screen.getByRole('button', { name: '+ Habilidade' }));
    };
    const salvar = () => fireEvent.click(screen.getByRole('button', { name: 'Salvar Habilidade' }));
    const nome = () => screen.getByLabelText('Nome da Habilidade');

    it('valida nome, dado e custo antes de salvar', () => {
        preparar();
        render(<HabilidadesDoPoder poderId={7} />);
        abrirNova();
        salvar();
        expect(screen.getByRole('alert').textContent).toContain('nome');
        digitar(nome(), 'Limbo');
        digitar(screen.getByPlaceholderText('1d4'), 'muito');
        salvar();
        expect(screen.getByRole('alert').textContent).toContain('Dado inválido');
        digitar(screen.getByPlaceholderText('1d4'), '');
        digitar(screen.getByLabelText(/Custo ao usar/, { selector: 'input' }), '150');
        digitar(screen.getByLabelText('Modo do custo'), 'percMax');
        salvar();
        expect(screen.getByRole('alert').textContent).toContain('Custo inválido');
        digitar(screen.getByLabelText('Modo do custo'), 'fixo');
        digitar(screen.getByLabelText(/Custo ao usar/, { selector: 'input' }), '-3');
        salvar();
        expect(screen.getByRole('alert').textContent).toContain('Custo inválido');
        expect(eu().poderes[0].habilidades).toBeUndefined();
    });
    it('cria com todos os campos e salva a ficha', () => {
        preparar();
        render(<HabilidadesDoPoder poderId={7} />);
        abrirNova();
        digitar(nome(), '  Sombra ✨ ');
        digitar(screen.getByLabelText(/Como se usa/), 'reacao');
        digitar(screen.getByPlaceholderText('1d4'), 'D8+2');
        digitar(screen.getByLabelText(/Custo ao usar/, { selector: 'input' }), '5');
        digitar(screen.getByLabelText('Energia do custo'), 'aura');
        digitar(screen.getByPlaceholderText('livre'), '3');
        digitar(screen.getByLabelText('Efeito que o Mestre resolve'), 'cega');
        fireEvent.click(screen.getByLabelText(/sem ativar o Poder/));
        fireEvent.click(screen.getByLabelText(/Não anunciar/));
        fireEvent.click(screen.getByLabelText(/Esta Habilidade é um Genjutsu/));
        salvar();
        const [h] = eu().poderes[0].habilidades;
        expect(h).toMatchObject({ nome: 'Sombra ✨', tipo: 'reacao', dados: '1d8+2', custo: { valor: 5, modo: 'fixo', energia: 'aura' }, usosMax: 3, usosPor: 'descanso', efeitoMesa: 'cega', semPoderLigado: true, secreta: true, genjutsu: { rank: 1 } });
        expect(JSON.stringify(h)).not.toContain('undefined');
        expect(sync.salvarFichaSilencioso).toHaveBeenCalled();
    });
    it('editar mantem o id, os custos extras e os contadores', () => {
        const extras = [{ valor: 5, modo: 'fixo', energia: 'mana' }, { valor: 7, modo: 'fixo', energia: 'aura' }];
        preparar([hab({ custo: extras, usosMax: 2, usosPor: 'cena' })]);
        render(<HabilidadesDoPoder poderId={7} />);
        usar();
        fireEvent.click(screen.getByRole('button', { name: 'Editar Limbo' }));
        digitar(nome(), 'Limbo II');
        salvar();
        const [h] = eu().poderes[0].habilidades;
        expect(h).toMatchObject({ id: 'h1', nome: 'Limbo II', custo: extras, usosMax: 2, usosPor: 'cena' });
        expect(screen.getByText('1/2 usos (por cena)')).toBeTruthy();
    });
    it('cancelar nao muda nada', () => {
        preparar([hab()]);
        render(<HabilidadesDoPoder poderId={7} />);
        fireEvent.click(screen.getByRole('button', { name: 'Editar Limbo' }));
        digitar(nome(), 'Outro');
        fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
        expect(eu().poderes[0].habilidades[0].nome).toBe('Limbo');
    });
    it('apagar respeita a confirmacao e remove a chave quando esvazia', () => {
        preparar([hab()]);
        window.confirm = vi.fn(() => false);
        render(<HabilidadesDoPoder poderId={7} />);
        fireEvent.click(screen.getByRole('button', { name: 'Apagar Limbo' }));
        expect(eu().poderes[0].habilidades).toHaveLength(1);
        window.confirm = vi.fn(() => true);
        fireEvent.click(screen.getByRole('button', { name: 'Apagar Limbo' }));
        expect('habilidades' in eu().poderes[0]).toBe(false);
    });
    it('no limite de 30 some o botao de nova', () => {
        preparar(Array.from({ length: 30 }, (_, i) => hab({ id: `h${i}`, nome: `H${i}` })));
        render(<HabilidadesDoPoder poderId={7} />);
        expect(screen.queryByRole('button', { name: '+ Habilidade' })).toBeNull();
    });
});

describe('HabilidadesDoPoder - Mestre na ficha de outro personagem', () => {
    it('gasta na ficha do alvo, salva o alvo e usa o nome dele no feed', async () => {
        preparar();
        useStore.setState({ isMestre: true, meuNome: 'Narrador', personagens: { Borin: ficha([hab({ tipo: 'acao', usosMax: 1 })]) } });
        render(<FichaAlvoProvider nome="Borin"><HabilidadesDoPoder poderId={7} /></FichaAlvoProvider>);
        const antes = getAcoesExibicao(useStore.getState().personagens.Borin).padrao.atual;
        await act(async () => { usar(); });
        const alvo = useStore.getState().personagens.Borin;
        expect(alvo.combate.usosPoderes.hab_7_h1.n).toBe(1);
        expect(getAcoesExibicao(alvo).padrao.atual).toBe(antes - 1);
        expect(eu().combate).toEqual({});
        expect(sync.salvarFichaAlvoSilencioso).toHaveBeenCalledWith('Borin');
        expect(sync.salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(feed()[0].texto).toContain('Borin usou Limbo');
    });
});
