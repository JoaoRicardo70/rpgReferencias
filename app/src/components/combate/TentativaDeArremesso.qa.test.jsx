import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-sync', () => ({ reivindicarEmpurrao: vi.fn() }));
vi.mock('../../services/arremesso', () => ({ processarPedido: vi.fn() }));
vi.mock('../../services/empurrao', () => ({ gravarNoCenario: vi.fn(), removerEmpurrao: vi.fn() }));

import useStore from '../../stores/useStore';
import { reivindicarEmpurrao } from '../../services/firebase-sync';
import { processarPedido } from '../../services/arremesso';
import { gravarNoCenario, removerEmpurrao } from '../../services/empurrao';
import TentativaDeArremesso, { LIMITE_TEXTO } from './TentativaDeArremesso';

const pedido = (extra = {}) => ({ id: 'e1', atacante: 'Alice', alvo: 'Bruno', fonte: 'Palma', tentativa: { estado: 'aguardando' }, executor: 'Carla', ...extra });
const cenario = (lista) => ({ empurroes: Object.fromEntries(lista.map(p => [p.id, p])) });
const montar = (lista, { meuNome = 'Carla', isMestre = true } = {}) => {
    act(() => { useStore.setState({ meuNome, isMestre, cenario: cenario(lista) }); });
    return render(<TentativaDeArremesso />);
};
const clicar = (name) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
const descrita = { tentativa: { estado: 'descrita', texto: 'Finco os pés' } };

beforeEach(() => {
    vi.clearAllMocks();
    // imita a transação: só a primeira reserva vale
    reivindicarEmpurrao.mockImplementation((id, quem, campo = 'executor') => {
        const c = useStore.getState().cenario;
        const p = c.empurroes?.[id];
        if (!p || p[campo]) return Promise.resolve(false);
        useStore.setState({ cenario: { ...c, empurroes: { ...c.empurroes, [id]: { ...p, [campo]: quem } } } });
        return Promise.resolve(true);
    });
});
afterEach(() => { cleanup(); act(() => { useStore.setState({ cenario: {} }); }); });

describe('cartão do jogador', () => {
    const jogador = { meuNome: 'Bruno', isMestre: false };
    it('mostra quem ataca, sem números de teste; Enviar exige texto', () => {
        montar([pedido()], jogador);
        const d = screen.getByRole('dialog');
        expect(d.textContent).toContain('Alice está prestes a te arremessar (Palma)');
        expect(screen.getByRole('button', { name: 'Enviar' }).disabled).toBe(true);
        fireEvent.change(screen.getByRole('textbox'), { target: { value: '   ' } });
        expect(screen.getByRole('button', { name: 'Enviar' }).disabled).toBe(true);
        expect(screen.getByRole('textbox').maxLength).toBe(LIMITE_TEXTO);
    });
    it('envia a descrição aparada e cortada', async () => {
        montar([pedido()], jogador);
        fireEvent.change(screen.getByRole('textbox'), { target: { value: `  ${'a'.repeat(500)}  ` } });
        await clicar('Enviar');
        expect(gravarNoCenario).toHaveBeenCalledWith({ 'empurroes/e1/tentativa': { estado: 'descrita', texto: 'a'.repeat(LIMITE_TEXTO) } });
        expect(processarPedido).not.toHaveBeenCalled();
    });
    it('"Não tentar" grava desistiu', async () => {
        montar([pedido({ tec: { puxa: true } })], jogador);
        expect(screen.getByRole('dialog').textContent).toContain('te puxar');
        await clicar('Não tentar');
        expect(gravarNoCenario).toHaveBeenCalledWith({ 'empurroes/e1/tentativa': { estado: 'desistiu' } });
    });
    it('não recria um pedido já resolvido', async () => {
        montar([pedido()], jogador);
        const botao = screen.getByRole('button', { name: 'Não tentar' });
        useStore.getState().cenario.empurroes = {};
        await act(async () => { fireEvent.click(botao); });
        expect(gravarNoCenario).not.toHaveBeenCalled();
    });
    it.each([
        ['outro jogador', [pedido()], 'Golem'],
        ['já descrita', [pedido(descrita)], 'Bruno'],
        ['pedido manual', [pedido({ manual: true })], 'Bruno'],
        ['sem tentativa', [pedido({ tentativa: undefined })], 'Bruno'],
    ])('%s: nada aparece', (_, lista, meuNome) => {
        const { container } = montar(lista, { meuNome, isMestre: false });
        expect(container.textContent).toBe('');
    });
});

describe('cartão do Mestre', () => {
    it.each([['Recusar (segue as regras)', 'recusar'], ['Dar vantagem', 'vantagem'], ['Facilitar muito', 'facil'], ['Sucesso automático', 'sucesso']])('%s resolve com %s', async (botao, decisao) => {
        montar([pedido(descrita)]);
        expect(screen.getByRole('region').textContent).toContain('Finco os pés');
        await clicar(botao);
        expect(processarPedido).toHaveBeenCalledTimes(1);
        expect(processarPedido.mock.calls[0][1]).toEqual({ decisao });
        expect(reivindicarEmpurrao).toHaveBeenCalledWith('e1', expect.stringMatching(/^ap_/), 'resolvendo');
    });
    it('dois cliques seguidos resolvem uma vez só', async () => {
        montar([pedido(descrita)]);
        await act(async () => {
            fireEvent.click(screen.getByRole('button', { name: 'Dar vantagem' }));
            fireEvent.click(screen.getByRole('button', { name: 'Sucesso automático' }));
        });
        expect(processarPedido).toHaveBeenCalledTimes(1);
    });
    it('outro aparelho já resolvendo: não resolve', async () => {
        montar([pedido({ ...descrita, resolvendo: 'ap_outro' })]);
        await clicar('Dar vantagem');
        expect(processarPedido).not.toHaveBeenCalled();
    });
    it('esperando: "Resolver sem esperar" recusa', async () => {
        montar([pedido()]);
        expect(screen.queryByRole('button', { name: 'Dar vantagem' })).toBeNull();
        await clicar('Resolver sem esperar');
        expect(processarPedido.mock.calls[0][1]).toEqual({ decisao: 'recusar' });
    });
    it('Cancelar o arremesso remove o pedido sem resolver', async () => {
        montar([pedido(descrita)]);
        await clicar('Cancelar o arremesso');
        expect(removerEmpurrao).toHaveBeenCalledWith('e1');
        expect(processarPedido).not.toHaveBeenCalled();
    });
    it('desistiu: o app que reservou resolve sozinho, uma vez', async () => {
        await act(async () => { montar([pedido({ tentativa: { estado: 'desistiu' } })]); });
        expect(processarPedido).toHaveBeenCalledTimes(1);
        expect(processarPedido.mock.calls[0][1]).toEqual({ decisao: 'recusar' });
        expect(screen.queryByRole('region')).toBeNull();
    });
    it('desistiu: outro Mestre não resolve sozinho, mas pode', async () => {
        await act(async () => { montar([pedido({ tentativa: { estado: 'desistiu' } })], { meuNome: 'Golem' }); });
        expect(processarPedido).not.toHaveBeenCalled();
        expect(screen.getByRole('region').textContent).toContain('não vai tentar');
        await clicar('Resolver sem esperar');
        expect(processarPedido).toHaveBeenCalledTimes(1);
    });
    it('desistiu e a reserva falha na gravação: o Mestre ainda consegue resolver', async () => {
        reivindicarEmpurrao.mockResolvedValue(null);
        await act(async () => { montar([pedido({ tentativa: { estado: 'desistiu' } })]); });
        expect(processarPedido).not.toHaveBeenCalled();
        expect(screen.queryByRole('button', { name: 'Resolver sem esperar' })).not.toBeNull();
    });
    it('o Mestre não decide a própria tentativa: só vê o cartão de jogador', () => {
        montar([pedido(descrita)], { meuNome: 'Bruno' });
        expect(screen.queryByRole('region')).toBeNull();
        cleanup();
        montar([pedido()], { meuNome: 'Bruno' });
        expect(screen.queryByRole('region')).toBeNull();
        expect(screen.getByRole('dialog')).toBeTruthy();
    });
});
