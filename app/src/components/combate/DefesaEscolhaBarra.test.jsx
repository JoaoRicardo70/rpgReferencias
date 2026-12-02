import React from 'react';
import { render, cleanup, screen, fireEvent, act, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import DefesaEscolhaBarra from './DefesaEscolhaBarra';
import useStore from '../../stores/useStore';
import { enviarParaFeed } from '../../services/firebase-sync';
import { abrirPedidoDeDefesa, lerPendentes } from '../../services/escolhaDefesa';

vi.mock('../../services/firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn() }));
vi.mock('../../services/gatilhosEventos', () => ({ dispararResultadoDoAcerto: vi.fn(() => []) }));

const ficha = (over = {}) => ({ poderes: [], passivas: [], inventario: [], ...over });
const pedido = (alvos = ['Defensor']) => ({ tipo: 'sistema', nome: 'Atacante', ts: 1, defesaPedido: { id: 'p1', alvos } });
function preparar(over = {}) {
    useStore.setState({ mesaId: 'mesa-teste', meuNome: 'Defensor', fichaDono: over.meuNome || 'Defensor', isMestre: false, minhaFicha: ficha(), feedCombate: [], personagens: { Atacante: ficha(), Defensor: ficha(), Goblin: ficha({ isNPC: true }) }, ...over });
}
const barra = () => screen.queryByRole('region', { name: 'Escolha de defesa' });
const botao = (n) => screen.queryByRole('button', { name: n });
const enviados = () => enviarParaFeed.mock.calls.map(c => c[0]);
function atacar() {
    abrirPedidoDeDefesa({ feedData: { tipo: 'acerto', ts: 5, nome: 'Atacante', acertoTotal: 987654 }, itens: [{ nome: 'Defensor' }], fichaAtacante: ficha(), poderAtacante: null });
    return enviados()[0];
}

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); preparar(); });
afterEach(() => cleanup());

describe('DefesaEscolhaBarra', () => {
    it('sem pedidos nao desenha nada', () => {
        render(<DefesaEscolhaBarra />);
        expect(barra()).toBeNull();
    });
    it('jogador alvo ve duas opcoes de aparencia identica', () => {
        preparar({ feedCombate: [pedido()] });
        render(<DefesaEscolhaBarra />);
        expect(screen.getByText(/Atacante atacou você\. Como você se defende\?/)).toBeTruthy();
        const botoes = within(barra()).getAllByRole('button');
        expect(botoes).toHaveLength(2);
        expect(botoes[0].textContent).toMatch(/Esquiva \(CA \d/);
        expect(botoes[1].textContent).toMatch(/Bloqueio \(CA \d/);
        const aparencia = (b) => [b.className, b.getAttribute('style'), b.getAttribute('title'), b.disabled];
        expect(aparencia(botoes[0])).toEqual(aparencia(botoes[1]));
        expect(barra().textContent).not.toMatch(/Indesvi|Imbloque|autom/i);
    });
    it('clicar envia a escolha uma vez e esconde o cartao', () => {
        preparar({ feedCombate: [pedido()] });
        render(<DefesaEscolhaBarra />);
        fireEvent.click(botao('Bloqueio de Defensor'));
        expect(enviarParaFeed).toHaveBeenCalledTimes(1);
        expect(enviados()[0]).toMatchObject({ nome: 'Defensor', defesaEscolha: { id: 'p1', alvo: 'Defensor', escolha: 'resistencia', porMestre: false } });
        expect(barra()).toBeNull();
    });
    it('terceiro jogador nao ve nada', () => {
        preparar({ meuNome: 'Curioso', feedCombate: [pedido(['Defensor', 'Goblin'])] });
        render(<DefesaEscolhaBarra />);
        expect(barra()).toBeNull();
    });
    it('terceiro jogador continua sem ver quando todos ja escolheram', () => {
        preparar({ meuNome: 'Curioso', feedCombate: [pedido(), { defesaEscolha: { id: 'p1', alvo: 'Defensor', escolha: 'evasiva' } }] });
        render(<DefesaEscolhaBarra />);
        expect(barra()).toBeNull();
    });
    it('Mestre escolhe pelo NPC', () => {
        preparar({ meuNome: 'Mestre', isMestre: true, feedCombate: [pedido(['Goblin'])] });
        render(<DefesaEscolhaBarra />);
        expect(screen.getByText(/Atacante atacou Goblin/)).toBeTruthy();
        fireEvent.click(botao('Esquiva de Goblin'));
        expect(enviados()[0]).toMatchObject({ nome: 'Mestre', defesaEscolha: { alvo: 'Goblin', escolha: 'evasiva', porMestre: true } });
    });
    it('Mestre so ve opcoes do jogador depois de "Resolver por"', () => {
        preparar({ meuNome: 'Mestre', isMestre: true, feedCombate: [pedido()] });
        render(<DefesaEscolhaBarra />);
        expect(botao('Esquiva de Defensor')).toBeNull();
        fireEvent.click(botao('Resolver por Defensor'));
        fireEvent.click(botao('Bloqueio de Defensor'));
        expect(enviados()[0]).toMatchObject({ nome: 'Mestre', defesaEscolha: { alvo: 'Defensor', escolha: 'resistencia', porMestre: true } });
    });
    it('Mestre que nao e o atacante pode descartar o ataque', () => {
        preparar({ meuNome: 'Mestre', isMestre: true, feedCombate: [pedido()] });
        render(<DefesaEscolhaBarra />);
        fireEvent.click(botao('Descartar ataque'));
        expect(enviados()[0]).toMatchObject({ defesaCancelada: { id: 'p1' } });
    });
    it('atacante ve a espera, sem opcoes, e pode cancelar', () => {
        preparar({ meuNome: 'Atacante' });
        const e = atacar();
        useStore.setState({ feedCombate: [e] });
        render(<DefesaEscolhaBarra />);
        expect(barra().textContent).toMatch(/aguardando a defesa de Defensor/);
        expect(barra().textContent).not.toMatch(/987654/);
        expect(botao(/Esquiva de/)).toBeNull();
        expect(botao(/Resolver por/)).toBeNull();
        act(() => { fireEvent.click(botao('Cancelar ataque')); });
        expect(enviados().at(-1)).toMatchObject({ defesaCancelada: { id: e.defesaPedido.id } });
        expect(lerPendentes()).toEqual([]);
    });
    it('aparelho do atacante publica o Acerto quando a escolha chega no feed', () => {
        preparar({ meuNome: 'Atacante' });
        const e = atacar();
        useStore.setState({ feedCombate: [e] });
        render(<DefesaEscolhaBarra />);
        act(() => { useStore.setState({ feedCombate: [e, { defesaEscolha: { id: e.defesaPedido.id, alvo: 'Defensor', escolha: 'evasiva' } }] }); });
        const finais = enviados().filter(x => x.tipo === 'acerto');
        expect(finais).toHaveLength(1);
        expect(finais[0].defesaPedidoId).toBe(e.defesaPedido.id);
        expect(barra()).toBeNull();
    });
    it('pedido cancelado some da tela do alvo', () => {
        preparar({ feedCombate: [pedido()] });
        render(<DefesaEscolhaBarra />);
        expect(barra()).not.toBeNull();
        act(() => { useStore.setState({ feedCombate: [pedido(), { defesaCancelada: { id: 'p1' } }] }); });
        expect(barra()).toBeNull();
    });
});
