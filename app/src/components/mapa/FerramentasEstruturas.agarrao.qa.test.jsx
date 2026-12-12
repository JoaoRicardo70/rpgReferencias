import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', async (original) => ({
    ...(await original()),
    salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn(), salvarCenarioCompleto: vi.fn(), salvarCamposPersonagem: vi.fn(), salvarCaminhosDoCenario: vi.fn(),
}));
const ctxMock = { valor: null };
vi.mock('./MapaFormContext', () => ({ MAP_SIZE: 8, urlSeguraParaCss: () => '', useMapaForm: () => ctxMock.valor }));

import useStore from '../../stores/useStore';
import * as fb from '../../services/firebase-sync';
import { arremessarNaMesa, reverterArremesso, lerRegistro } from '../../services/arremesso';
import { agarrePor } from '../../core/agarrao';
import { BotoesEstruturas, PainelEstruturas } from './FerramentasEstruturas';

const barra = (b) => ({ base: b, mBase: 1, mGeral: 1, mFormas: 1, mAbsoluto: 1, mUnico: '1.0', atual: b });
const ficha = (x, extra = {}) => ({
    posicao: { x, y: 0, z: 0, cenaId: 'default' }, vida: barra(5000000), mana: barra(1e6), aura: barra(1e6), chakra: barra(1e6), corpo: barra(1e6),
    forca: { base: 1000000 }, constituicao: { base: 1000000 }, divisores: {}, poderes: [], inventario: [], passivas: [], dominios: {}, combate: {}, ...extra,
});
const preso = (x) => ficha(x, { condicoes: [{ id: 'agarrado', stacks: 1, fonte: 'Alice' }] });
const st = () => useStore.getState();
const porCaminho = (obj, caminho, v) => {
    const partes = caminho.split('/');
    let no = obj;
    partes.slice(0, -1).forEach((k) => { if (!no[k]) no[k] = {}; no = no[k]; });
    if (v === null) delete no[partes.at(-1)]; else no[partes.at(-1)] = v;
};

function montar({ bruno = ficha(5), pedidos = [], cenario = {} } = {}) {
    const jogadores = { Alice: ficha(4), Bruno: bruno };
    act(() => {
        useStore.setState({ isMestre: true, meuNome: 'Mestre1', minhaFicha: ficha(20), mesaId: 'mesa-qa', ferramentaMapa: null, registroArremessos: [], personagens: jogadores,
            cenario: { ativa: 'default', lista: { default: { nome: 'Cena', escala: 1.5 } }, empurroes: Object.fromEntries(pedidos.map(p => [p.id, p])), ...cenario } });
    });
    // como o MapaFormContext faz no arremesso manual
    const arremessarPersonagem = vi.fn((nome, resultado, pct, detalhes) => arremessarNaMesa({ nome, ficha: st().personagens[nome], resultado, pct, cenaId: 'default', detalhes }));
    ctxMock.valor = { isMestre: true, modo3D: false, cenaRenderId: 'default', cenaAtual: { escala: 1.5 }, jogadores, cenario: {}, inspecao: null, arremessarPersonagem };
    return render(<><BotoesEstruturas /><PainelEstruturas /></>);
}
const botao = (n) => screen.getByRole('button', { name: n });
const escolher = (rotulo, value) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value } });
const painel = () => screen.queryByRole('region', { name: 'Agarrão' });
const pedido = (extra = {}) => ({ id: 'g1', atacante: 'Alice', alvo: 'Bruno', casas: 3, fonte: 'Agarrão', cenaId: 'default', criadoEm: Date.now(), auto: true, agarrao: true, direcao: 'longe', ...extra });
const verEConfirmar = () => { fireEvent.click(botao(/Ver arremesso/)); fireEvent.click(botao(/✅ Arremessar/)); };
const grip = () => agarrePor(st().personagens.Bruno, 'Alice');

beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    fb.salvarCaminhosDoCenario.mockImplementation((a) => {
        const c = JSON.parse(JSON.stringify(st().cenario || {}));
        Object.entries(a).forEach(([k, v]) => porCaminho(c, k, v));
        useStore.setState({ cenario: c });
        return Promise.resolve(true);
    });
    fb.salvarCamposPersonagem.mockImplementation((nome, campos) => {
        const p = JSON.parse(JSON.stringify(st().personagens[nome]));
        Object.entries(campos).forEach(([k, v]) => porCaminho(p, k, v));
        useStore.setState({ personagens: { ...st().personagens, [nome]: p } });
        return Promise.resolve(true);
    });
});
afterEach(() => { cleanup(); act(() => { useStore.setState({ ferramentaMapa: null, personagens: {}, cenario: {}, registroArremessos: [] }); }); });

describe('painel de Agarrão do Mestre', () => {
    it('abre e fecha pelo botão e pelo Fechar', () => {
        montar();
        fireEvent.click(botao(/✊ Agarrão/));
        expect(painel()).toBeTruthy();
        fireEvent.click(botao('Fechar'));
        expect(painel()).toBeNull();
    });
    it('Agarrar só com dois personagens diferentes; grava e avisa', () => {
        montar();
        fireEvent.click(botao(/✊ Agarrão/));
        expect(botao('Agarrar').disabled).toBe(true);
        escolher('Quem agarra', 'Alice');
        escolher('Quem é agarrado', 'Alice');
        expect(botao('Agarrar').disabled).toBe(true);
        escolher('Quem é agarrado', 'Bruno');
        fireEvent.click(botao('Agarrar'));
        expect(grip()).toBe(1);
        expect(fb.enviarParaFeed.mock.calls[0][0].texto).toBe('✊ Alice agarrou Bruno.');
    });
    it('lista os pares e solta', () => {
        montar({ bruno: preso(5) });
        fireEvent.click(botao(/✊ Agarrão/));
        expect(painel().textContent).toContain('Alice → Bruno');
        fireEvent.click(botao('Soltar Bruno'));
        expect(grip()).toBe(0);
    });
    it('token escondido: o aviso do agarrão não vai para os jogadores', () => {
        montar({ cenario: { tokensOcultos: ['Alice'] } });
        fireEvent.click(botao(/✊ Agarrão/));
        escolher('Quem agarra', 'Alice');
        escolher('Quem é agarrado', 'Bruno');
        fireEvent.click(botao('Agarrar'));
        expect(fb.enviarParaFeed.mock.calls[0][0].privado).toBe(true);
    });
});

describe('arremesso de agarrado montado à mão', () => {
    const desligado = { arremessoManual: true };
    it('"para longe": confirma, move, solta e remove o pedido', () => {
        montar({ bruno: preso(5), pedidos: [pedido()], cenario: desligado });
        verEConfirmar();
        expect(st().personagens.Bruno.posicao.x).toBe(8);
        expect(grip()).toBe(0);
        expect(st().cenario.empurroes.g1).toBeUndefined();
    });
    it('contra o chão leva a altura negativa até a prévia e bate no chão', () => {
        montar({ bruno: preso(5), pedidos: [pedido({ direcao: 'chao' })], cenario: desligado });
        verEConfirmar();
        expect(ctxMock.valor.arremessarPersonagem.mock.calls[0][1].impacto.tipo).toBe('chao');
        expect(grip()).toBe(0);
    });
    it('Cancelar mantém o agarre e o pedido', () => {
        montar({ bruno: preso(5), pedidos: [pedido()], cenario: desligado });
        fireEvent.click(botao(/Ver arremesso/));
        fireEvent.click(botao('Cancelar'));
        expect(grip()).toBe(1);
        expect(st().cenario.empurroes.g1).toBeTruthy();
    });
    it('trocando quem voa, o agarrado continua preso', () => {
        montar({ bruno: preso(5), pedidos: [pedido()], cenario: desligado });
        fireEvent.click(botao(/Ver arremesso/));
        escolher('Quem é arremessado', 'Alice');
        act(() => { useStore.getState().setFerramentaMapa({ ...useStore.getState().ferramentaMapa, casa: { x: 1, y: 0 } }); });
        fireEvent.click(botao(/✅ Arremessar/));
        expect(grip()).toBe(1);
        expect(st().cenario.empurroes.g1).toBeTruthy();
    });
    it('Reverter um agarrão confirmado à mão devolve posição e agarre', () => {
        montar({ bruno: preso(5), pedidos: [pedido()], cenario: desligado });
        verEConfirmar();
        expect(reverterArremesso(lerRegistro()[0].id)).toBe(true);
        expect(st().personagens.Bruno.posicao.x).toBe(5);
        expect(grip()).toBe(1);
    });
});
