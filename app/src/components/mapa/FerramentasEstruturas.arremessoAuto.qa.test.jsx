import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import useStore from '../../stores/useStore';
import { salvarCaminhosDoCenario } from '../../services/firebase-sync';
import { reverterArremesso, gravarRegistro } from '../../services/arremesso';
import { BotoesEstruturas, PainelEstruturas } from './FerramentasEstruturas';
import { VALIDADE_PEDIDO_MS } from './useArremessoAutomatico';

vi.mock('../../services/firebase-sync', async (original) => ({
    ...(await original()),
    salvarCaminhosDoCenario: vi.fn(() => Promise.resolve(true)),
}));
vi.mock('../../services/arremesso', async (original) => ({ ...(await original()), reverterArremesso: vi.fn() }));
const ctxMock = { valor: null };
vi.mock('./MapaFormContext', () => ({ MAP_SIZE: 8, urlSeguraParaCss: () => '', useMapaForm: () => ctxMock.valor }));

const noMapa = (x) => ({ posicao: { x, y: 0, z: 0, cenaId: 'default' } });
const pedido = (id, extra = {}) => ({ id, atacante: 'Alice', alvo: 'Bruno', casas: 3, fonte: 'Palma', cenaId: 'default', criadoEm: Date.now(), auto: true, ...extra });

function montar({ isMestre = true, pedidos = [], cenario = {} } = {}) {
    ctxMock.valor = { isMestre, modo3D: false, cenaRenderId: 'default', cenaAtual: { escala: 1.5 }, jogadores: { Alice: noMapa(1), Bruno: noMapa(2) }, cenario: {}, inspecao: null };
    act(() => { useStore.setState({ isMestre, mesaId: 'mesa-qa', ferramentaMapa: null, registroArremessos: [], cenario: { ativa: 'default', empurroes: Object.fromEntries(pedidos.map(p => [p.id, p])), ...cenario } }); });
    return render(<><BotoesEstruturas /><PainelEstruturas /></>);
}
const botao = (n) => screen.getByRole('button', { name: n });
const abrirRegistro = () => fireEvent.click(botao(/📜 Arremessos/));
const painel = () => screen.queryByRole('region', { name: 'Registro de arremessos' });
const esperando = () => screen.queryByRole('region', { name: 'Empurrões esperando' });

const entradas = [
    { id: 'a', nome: 'Bruno', atacante: 'Alice', fonte: 'Palma', motivo: 'golpe', auto: true, resistiu: true, teste: { resistiu: true, automatico: null, desvantagem: true, atacante: { dado: 3, mod: 10, total: 13 }, alvo: { dado: 17, mod: 12, total: 29, atributo: 'Força' } } },
    { id: 'b', nome: 'Carla', atacante: 'Golem', fonte: 'Soco', motivo: 'poder', auto: true, resistiu: false, teste: { automatico: 'Paralisado' }, estruturas: ['Cerca'], quebradas: [{ x: 1, y: 1 }], impacto: 'Muralha', dano: { pct: 20, perdida: 5, fadiga: 1 } },
    { id: 'c', nome: 'Orc', auto: false, estruturas: [], quebradas: [], impacto: null, dano: null, desfeito: true },
];

beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); });
afterEach(() => { cleanup(); act(() => { useStore.setState({ ferramentaMapa: null, registroArremessos: [], cenario: {} }); }); });

describe('interruptor do arremesso automático', () => {
    it('mostra ligado por padrão e desliga gravando arremessoManual', () => {
        montar();
        const b = botao(/Automático: ligado/);
        expect(b.getAttribute('aria-pressed')).toBe('true');
        fireEvent.click(b);
        expect(salvarCaminhosDoCenario).toHaveBeenCalledWith({ arremessoManual: true });
    });
    it('religar marca como manual só os pedidos automáticos que esperavam', () => {
        montar({ pedidos: [pedido('e1'), pedido('e2', { auto: undefined })], cenario: { arremessoManual: true } });
        fireEvent.click(botao(/Automático: desligado/));
        expect(salvarCaminhosDoCenario).toHaveBeenCalledWith({ arremessoManual: null, 'empurroes/e1/manual': true });
    });
    it('jogador não vê os controles', () => {
        montar({ isMestre: false });
        expect(screen.queryByRole('button')).toBeNull();
    });
});

describe('pedidos esperando com o automático ligado', () => {
    it('pedido automático recente não aparece', () => {
        montar({ pedidos: [pedido('e1')] });
        expect(esperando()).toBeNull();
    });
    it.each([
        ['sem direção (manual)', { manual: true }],
        ['antigo demais', { criadoEm: Date.now() - VALIDADE_PEDIDO_MS - 60000 }],
        ['reservado e abandonado', { executor: 'Golem', criadoEm: Date.now() - 60000 }],
        ['não automático', { auto: undefined }],
    ])('%s aparece', (_, extra) => {
        montar({ pedidos: [pedido('e1', extra)] });
        expect(esperando()).not.toBeNull();
    });
    it('desligado: mostra também os automáticos', () => {
        montar({ pedidos: [pedido('e1')], cenario: { arremessoManual: true } });
        expect(esperando()).not.toBeNull();
    });
});

describe('painel de registro', () => {
    it('abre, mostra vazio e fecha', () => {
        montar();
        abrirRegistro();
        expect(painel().textContent).toContain('Nenhum arremesso');
        fireEvent.click(botao('Fechar'));
        expect(painel()).toBeNull();
    });
    it('clicar de novo no botão fecha', () => {
        montar();
        abrirRegistro();
        abrirRegistro();
        expect(painel()).toBeNull();
    });
    it('carrega do aparelho e mostra testes, motivo, estruturas e impacto, do mais novo ao mais antigo', () => {
        montar();
        gravarRegistro(entradas);
        act(() => { useStore.setState({ registroArremessos: [] }); });
        abrirRegistro();
        const t = painel().textContent;
        expect(t).toContain('Bruno se segurou');
        expect(t).toContain('golpe de Alice (Palma, golpe forte)');
        expect(t).toContain('d20 3 + 10 = 13');
        expect(t).toContain('d20 17 + 12 = 29');
        expect(t).toContain('com desvantagem');
        expect(t).toContain('Falha automática: Paralisado.');
        expect(t).toContain('destruiu: Cerca (1 casa(s))');
        expect(t).toContain('bateu em: Muralha');
        expect(t).toContain('Impacto: 20% da Vida');
        expect(t).toContain('arremesso manual');
        expect(t.indexOf('Orc')).toBeLessThan(t.indexOf('Carla'));
    });
    it('Reverter só em quem voou e não foi desfeito', () => {
        montar();
        gravarRegistro(entradas);
        abrirRegistro();
        const botoes = screen.getAllByRole('button', { name: /Reverter/ });
        expect(botoes).toHaveLength(1);
        fireEvent.click(botoes[0]);
        expect(reverterArremesso).toHaveBeenCalledWith('b');
    });
    it('Ocultar valores esconde os números e a escolha persiste', () => {
        montar();
        gravarRegistro(entradas);
        abrirRegistro();
        fireEvent.click(botao(/Ocultar valores/));
        expect(painel().textContent).not.toMatch(/d20|Impacto:|Falha automática/);
        expect(painel().textContent).toContain('Bruno se segurou');
        expect(localStorage.getItem('rpgArremessoOcultarValores')).toBe('1');
        cleanup();
        montar();
        gravarRegistro(entradas);
        abrirRegistro();
        expect(painel().textContent).not.toContain('d20');
        fireEvent.click(botao(/Mostrar valores/));
        expect(painel().textContent).toContain('d20');
    });
    it('abrir o registro não envia nada ao servidor', () => {
        montar();
        gravarRegistro(entradas);
        abrirRegistro();
        expect(salvarCaminhosDoCenario).not.toHaveBeenCalled();
    });
});

describe('puxão no Mapa', () => {
    const manual = (jogadores) => {
        const r = montar({ pedidos: [pedido('e1', { auto: undefined, tec: { puxa: true } })], cenario: { arremessoManual: true } });
        ctxMock.valor = { ...ctxMock.valor, jogadores, arremessarPersonagem: vi.fn() };
        r.rerender(<><BotoesEstruturas /><PainelEstruturas /></>);
        return ctxMock.valor;
    };
    const em = (x, z) => ({ posicao: { x, y: 0, z, cenaId: 'default' } });
    const confirmar = () => { fireEvent.click(botao(/Ver arremesso/)); fireEvent.click(botao(/✅ Arremessar/)); };
    it('diz "puxa" e monta o destino ao lado de quem puxa', () => {
        const ctx = manual({ Alice: em(1, 0), Bruno: em(6, 0) });
        expect(esperando().textContent).toContain('Alice puxa Bruno');
        confirmar();
        expect(ctx.arremessarPersonagem.mock.calls[0][1].destino).toMatchObject({ x: 3, y: 0 });
    });
    it('puxão vertical montado à mão leva o alvo para a altura certa', () => {
        const ctx = manual({ Alice: em(1, 0), Bruno: em(2, 30) });
        confirmar();
        expect(ctx.arremessarPersonagem.mock.calls[0][1].destino.z).toBeLessThan(30);
    });
});
