import React from 'react';
import { render, cleanup, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({
    enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarCamposPersonagem: vi.fn(),
    salvarFichaAlvoSilencioso: vi.fn(), salvarFichaAlvoImediato: vi.fn(), salvarFirebaseImediato: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));

import AjudarAliado from './AjudarAliado';
import useStore from '../../stores/useStore';
import { enviarParaFeed, salvarFichaSilencioso, salvarCamposPersonagem } from '../../services/firebase-sync';

const em = (x, y) => ({ posicao: { x, y, cenaId: 'default' } });
const ficha = (over = {}) => ({ poderes: [], passivas: [], inventario: [], vida: { atual: 10 }, ...over });
const comBonus = (alcance, over = {}) => ficha({ passivas: [{ nome: 'Tatica', efeitos: [{ atributo: 'ajudar_bonus', propriedade: 'base', valor: alcance }] }], ...over });
const cenario = (over = {}) => ({ ativa: 'default', lista: { default: { escala: 1.5 } }, tokensOcultos: [], ...over });
let aviso;

function preparar(over = {}) {
    aviso = vi.fn();
    useStore.setState({
        meuNome: 'Heroi', fichaDono: 'Heroi', isMestre: false, cenario: cenario(), alvoSelecionado: 'pj:Vilao', adicionarAviso: aviso,
        minhaFicha: ficha(em(5, 5)),
        personagens: { Aliado: ficha(em(4, 5)), Amigo: ficha(em(3, 3)), Vilao: ficha({ isNPC: true, ...em(5, 6) }), Goblin: ficha({ isNPC: true, ...em(8, 8) }) },
        ...over,
    });
}
const seletor = () => screen.getByLabelText('Aliado que você vai ajudar');
const opcoes = () => Array.from(seletor().querySelectorAll('option')).map(o => o.value).filter(Boolean);
const botao = () => screen.getByRole('button', { name: /Ajudar/ });
const escolher = (n) => fireEvent.change(seletor(), { target: { value: n } });
const acoes = () => useStore.getState().minhaFicha.acoes;

beforeEach(() => { vi.clearAllMocks(); preparar(); });
afterEach(() => cleanup());

describe('AjudarAliado - exibicao', () => {
    it('mostra titulo, custo Acao e a dica com o alcance 1', () => {
        render(<AjudarAliado />);
        expect(screen.getByText(/Ajudar um aliado/)).toBeTruthy();
        expect(document.querySelector('.segurar-acao-contagem').textContent).toBe('Ação');
        expect(screen.getByText(/Você precisa estar a até 1 quadrado/)).toBeTruthy();
        expect(screen.getByText(/rola com \+1 vantagem/)).toBeTruthy();
    });
    it('com ajudar_bonus mostra Acao Bonus e o alcance maior', () => {
        preparar({ minhaFicha: comBonus(6, em(5, 5)) });
        render(<AjudarAliado />);
        expect(document.querySelector('.segurar-acao-contagem').textContent).toBe('Ação Bônus');
        expect(screen.getByText(/até 6 quadrado/)).toBeTruthy();
    });
    it('sem ficha ou sem nome nao desenha nada', () => {
        preparar({ minhaFicha: null });
        const { container } = render(<AjudarAliado />);
        expect(container.textContent).toBe('');
    });
    it('lista so aliados: sem mim, sem o inimigo mirado e sem NPCs hostis', () => {
        render(<AjudarAliado />);
        expect(opcoes()).toEqual(['Aliado', 'Amigo']);
    });
    it('o aliado nao pode ser o proprio inimigo mirado', () => {
        preparar({ alvoSelecionado: 'pj:Amigo' });
        render(<AjudarAliado />);
        expect(opcoes()).toEqual(['Aliado']);
    });
    it('sem alvo mirado: botao desligado e dica pede para mirar', () => {
        preparar({ alvoSelecionado: null });
        render(<AjudarAliado />);
        escolher('Aliado');
        expect(botao().disabled).toBe(true);
        expect(screen.getByText(/Mire no Mapa o inimigo/)).toBeTruthy();
    });
    it('sem aliado escolhido: botao desligado; com aliado e alvo: ligado e cita o alvo', () => {
        render(<AjudarAliado />);
        expect(botao().disabled).toBe(true);
        escolher('Aliado');
        expect(botao().disabled).toBe(false);
        expect(botao().textContent).toMatch(/Ajudar contra Vilao/);
    });
    it('mostra as ajudas que eu recebi', () => {
        preparar({ minhaFicha: ficha({ ...em(5, 5), combate: { ajudas: [{ de: 'Aliado', alvo: 'Vilao', restam: 2 }] } }) });
        render(<AjudarAliado />);
        expect(screen.getByText('🤝 Aliado ajuda contra Vilao: +1 vantagem no próximo ataque')).toBeTruthy();
    });
});

describe('AjudarAliado - nomes que o jogador nao pode ver', () => {
    it('token oculto nao aparece na lista do jogador, nem como texto', () => {
        preparar({ cenario: cenario({ tokensOcultos: ['Amigo'] }) });
        const { container } = render(<AjudarAliado />);
        expect(opcoes()).toEqual(['Aliado']);
        expect(container.textContent).not.toMatch(/Amigo/);
    });
    it('o Mestre ve o token oculto na lista', () => {
        preparar({ isMestre: true, meuNome: 'Mestre', fichaDono: 'Mestre', cenario: cenario({ tokensOcultos: ['Amigo'] }), minhaFicha: ficha(em(5, 5)) });
        render(<AjudarAliado />);
        expect(opcoes()).toEqual(['Aliado', 'Amigo']);
    });
    it('jogador cego que nao percebe nada: nenhum aliado listado e o alvo aparece como vulto', () => {
        preparar({ minhaFicha: ficha({ ...em(5, 5), condicoes: [{ id: 'cego', stacks: 1 }] }), cenario: cenario({ percepcaoCegos: { Heroi: 'nada' } }) });
        const { container } = render(<AjudarAliado />);
        expect(opcoes()).toEqual([]);
        expect(container.textContent).not.toMatch(/Vilao|Aliado|Amigo/);
    });
    it('jogador cego que so ve vultos: so quem ele mirou, mas o aliado nao mirado e invisivel', () => {
        preparar({ minhaFicha: ficha({ ...em(5, 5), condicoes: [{ id: 'cego', stacks: 1 }] }), cenario: cenario({ percepcaoCegos: { Heroi: 'vultos' } }) });
        render(<AjudarAliado />);
        expect(opcoes()).toEqual([]);
    });
    it('ajudas recebidas de/contra alguem que o cego nao distingue viram vulto', () => {
        preparar({ minhaFicha: ficha({ ...em(5, 5), condicoes: [{ id: 'cego', stacks: 1 }], combate: { ajudas: [{ de: 'Aliado', alvo: 'Vilao', restam: 2 }] } }), cenario: cenario({ percepcaoCegos: { Heroi: 'vultos' } }) });
        const { container } = render(<AjudarAliado />);
        expect(container.textContent).toMatch(/vulto ajuda contra vulto/);
        expect(container.textContent).not.toMatch(/Aliado|Vilao/);
    });
});

describe('AjudarAliado - clique', () => {
    it('Ajudar gasta 1 Acao, grava a ajuda no aliado, avisa o Feed e limpa a escolha', () => {
        render(<AjudarAliado />);
        escolher('Aliado');
        fireEvent.click(botao());
        expect(acoes().padrao.atual).toBe(1);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(salvarCamposPersonagem).toHaveBeenCalledWith('Aliado', { 'combate/ajudas': [{ de: 'Heroi', alvo: 'Vilao', restam: 2 }] });
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
        expect(seletor().value).toBe('');
        expect(botao().disabled).toBe(true);
        expect(aviso).not.toHaveBeenCalled();
    });
    it('com ajudar_bonus gasta Acao Bonus e nao a Acao', () => {
        preparar({ minhaFicha: comBonus(6, em(5, 5)) });
        render(<AjudarAliado />);
        escolher('Aliado');
        fireEvent.click(botao());
        expect(acoes().bonus.atual).toBe(1);
        expect(acoes().padrao.atual).toBe(2);
    });
    it('clique duplo: gasta uma vez so e grava uma vez', () => {
        render(<AjudarAliado />);
        escolher('Aliado');
        const b = botao();
        fireEvent.click(b);
        fireEvent.click(b);
        expect(acoes().padrao.atual).toBe(1);
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
    });
    it('erro (longe demais): mostra aviso, nao gasta e nao grava; clique duplo avisa uma vez so', () => {
        preparar({ minhaFicha: ficha(em(0, 0)) });
        render(<AjudarAliado />);
        escolher('Aliado');
        const b = botao();
        fireEvent.click(b);
        fireEvent.click(b);
        expect(aviso).toHaveBeenCalledTimes(1);
        expect(aviso.mock.calls[0][0]).toMatch(/Longe demais/);
        expect(aviso.mock.calls[0][1]).toBe('alerta');
        expect(acoes()).toBeUndefined();
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(seletor().value).toBe('Aliado');
    });
    it('sem Acao e confirm recusado: nada e gasto nem gravado e a escolha fica', () => {
        vi.spyOn(window, 'confirm').mockReturnValue(false);
        preparar({ minhaFicha: ficha({ ...em(5, 5), acoes: { padrao: { atual: 0 } } }) });
        render(<AjudarAliado />);
        escolher('Aliado');
        fireEvent.click(botao());
        expect(window.confirm).toHaveBeenCalledTimes(1);
        expect(acoes().padrao.atual).toBe(0);
        expect(salvarCamposPersonagem).not.toHaveBeenCalled();
        expect(enviarParaFeed).not.toHaveBeenCalled();
        expect(seletor().value).toBe('Aliado');
        expect(aviso).not.toHaveBeenCalled();
        window.confirm.mockRestore();
    });
    it('sem Acao e confirm aceito: ajuda mesmo assim', () => {
        vi.spyOn(window, 'confirm').mockReturnValue(true);
        preparar({ minhaFicha: ficha({ ...em(5, 5), acoes: { padrao: { atual: 0 } } }) });
        render(<AjudarAliado />);
        escolher('Aliado');
        fireEvent.click(botao());
        expect(salvarCamposPersonagem).toHaveBeenCalledTimes(1);
        expect(acoes().padrao.atual).toBe(0);
        window.confirm.mockRestore();
    });
    it('aliado que saiu da lista depois de escolhido: botao desliga', () => {
        render(<AjudarAliado />);
        escolher('Aliado');
        expect(botao().disabled).toBe(false);
        fireEvent.change(seletor(), { target: { value: 'NaoExiste' } });
        expect(botao().disabled).toBe(true);
    });
});
