import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor, act, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/firebase-config', () => ({ db: {} }));
vi.mock('../../services/firebase-sync', () => ({ salvarCamposPersonagem: vi.fn(), salvarFichaSilencioso: vi.fn(), enviarParaFeed: vi.fn() }));
vi.mock('../../services/registro-sync', () => ({
    iniciarListenerRegistro: vi.fn(),
    definirLiberacao: vi.fn(() => Promise.resolve(true)),
    criarPedido: vi.fn(() => Promise.resolve(true)),
    removerPedido: vi.fn(() => Promise.resolve(true)),
    salvarModelo: vi.fn(),
    removerModelo: vi.fn(),
}));
vi.mock('../../services/ensinar', () => ({ enviarEnsinamento: vi.fn(() => Promise.resolve({ ok: true })) }));

import CompendioRegistro from './CompendioRegistro';
import useStore from '../../stores/useStore';
import { iniciarListenerRegistro, criarPedido, removerPedido, salvarModelo, removerModelo } from '../../services/registro-sync';
import { enviarEnsinamento } from '../../services/ensinar';

const CHAVE = 'modelo__mod_1';
const modelo = (id = 'mod_1', extra = {}) => ({ id, tipo: 'poder', item: { nome: 'Chama Comum', categoria: 'habilidade', descricao: 'Base.', ...extra }, criadoEm: 1, atualizadoEm: 1 });

let registro;
let emitir;
function montar({ isMestre = true, meuNome = 'Narrador', liberacoes = {}, pedidos = {}, modelos = { mod_1: modelo() }, personagens } = {}) {
    registro = { liberacoes, pedidos, modelos };
    useStore.setState({
        isMestre, meuNome,
        personagens: personagens || {
            Heroi: { poderes: [{ id: 'p1', nome: 'Corte', descricao: 'Um corte.' }] },
            Aluno: { poderes: [] },
            Vilao: { isNPC: true, poderes: [{ id: 'v1', nome: 'Sombra' }] },
        },
    });
    iniciarListenerRegistro.mockImplementation((cb) => { emitir = (r) => { registro = r; cb(r); }; cb(registro); return () => {}; });
    return render(<CompendioRegistro />);
}
const pedido = (chave) => ({ ped_1: { id: 'ped_1', de: 'Aluno', chave, ts: 1 } });
const linha = (nome) => screen.getByText(nome, { selector: '.registro-item strong' }).closest('.registro-item');
const filtrarOrigem = (value) => fireEvent.change(screen.getByLabelText('Filtrar por tipo de dono'), { target: { value } });

beforeEach(() => {
    vi.clearAllMocks();
    salvarModelo.mockImplementation(async (m) => { emitir({ ...registro, modelos: { ...registro.modelos, [m.id]: m } }); return true; });
    removerModelo.mockImplementation(async (id) => { const modelos = { ...registro.modelos }; delete modelos[id]; emitir({ ...registro, modelos }); return true; });
});
afterEach(() => cleanup());

describe('Grimório Supremo com modelos - Mestre', () => {
    it('lista o modelo junto das capacidades das fichas, marcado como Modelo', () => {
        montar();
        expect(linha('Chama Comum').textContent).toContain('📐 Modelo');
        expect(linha('Chama Comum').textContent).not.toMatch(/🧑|👹/);
        expect(within(linha('Chama Comum')).getByText('✏️ Editar')).toBeTruthy();
        expect(within(linha('Chama Comum')).queryByText(/Tornar genérica|Atualizar modelo/)).toBeNull();
        expect(within(linha('Corte')).getByText('📐 Tornar genérica')).toBeTruthy();
    });
    it('"Só modelos" mostra apenas modelos; "Só jogadores" e "Só NPCs" os excluem', () => {
        montar();
        filtrarOrigem('modelo');
        expect(screen.getByText('Chama Comum')).toBeTruthy();
        expect(screen.queryByText('Corte')).toBeNull();
        expect(screen.queryByText('Sombra')).toBeNull();
        filtrarOrigem('jogador');
        expect(screen.queryByText('Chama Comum')).toBeNull();
        filtrarOrigem('npc');
        expect(screen.queryByText('Chama Comum')).toBeNull();
        expect(screen.getByText('Sombra')).toBeTruthy();
    });
    it('dados inválidos do servidor são ignorados sem quebrar a tela', () => {
        montar({ modelos: { a: null, b: 'x', mod_c: { id: 'mod_c' }, mod_d: modelo('mod_d', { nome: 9 }), mod_e: modelo('mod_e', { categoria: 'singularidade' }) } });
        filtrarOrigem('modelo');
        expect(screen.getByText('Nada encontrado nas fichas.')).toBeTruthy();
    });
    it('tornar genérica faz o modelo aparecer na lista; apagar tira', async () => {
        montar({ modelos: {} });
        fireEvent.click(within(linha('Corte')).getByText('📐 Tornar genérica'));
        await waitFor(() => expect(screen.getAllByText('Corte', { selector: 'strong' })).toHaveLength(2));
        filtrarOrigem('modelo');
        fireEvent.click(within(linha('Corte')).getByText('🗑️ Apagar'));
        fireEvent.click(screen.getByText('Apagar'));
        await waitFor(() => expect(screen.queryByText('Corte', { selector: 'strong' })).toBeNull());
    });
    it('modelo apagado por outro Mestre com a confirmação aberta não quebra a tela', () => {
        montar({ modelos: { mod_1: modelo('mod_1', { nome: 'Corte' }) } });
        fireEvent.click(screen.getByText('📐 Atualizar modelo'));
        expect(screen.getByRole('alertdialog')).toBeTruthy();
        act(() => emitir({ ...registro, modelos: {} }));
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(within(linha('Corte')).getByText('📐 Tornar genérica')).toBeTruthy();
    });
    it('aprovar pedido de um modelo envia a oferta em nome do "Mestre"', async () => {
        montar({ pedidos: pedido(CHAVE) });
        expect(screen.getByText(/de 📐 Modelo/)).toBeTruthy();
        fireEvent.click(screen.getByText('Aprovar'));
        await waitFor(() => expect(removerPedido).toHaveBeenCalledWith('ped_1'));
        expect(enviarEnsinamento).toHaveBeenCalledTimes(1);
        expect(enviarEnsinamento.mock.calls[0][0]).toMatchObject({ professor: 'Mestre', tipo: 'poder', nivel: 50, alunos: ['Aluno'], item: { nome: 'Chama Comum' } });
    });
    it('aprovar pedido de item de NPC também sai como "Mestre"; de jogador, em nome dele', async () => {
        montar({ pedidos: pedido('Vilao__poder__v1') });
        fireEvent.click(screen.getByText('Aprovar'));
        await waitFor(() => expect(enviarEnsinamento).toHaveBeenCalled());
        expect(enviarEnsinamento.mock.calls[0][0].professor).toBe('Mestre');
        cleanup(); vi.clearAllMocks();
        montar({ pedidos: pedido('Heroi__poder__p1') });
        fireEvent.click(screen.getByText('Aprovar'));
        await waitFor(() => expect(enviarEnsinamento).toHaveBeenCalled());
        expect(enviarEnsinamento.mock.calls[0][0].professor).toBe('Heroi');
    });
    it('pedido de modelo já apagado é descartado sem enviar', async () => {
        montar({ modelos: {}, pedidos: pedido(CHAVE) });
        fireEvent.click(screen.getByText('Aprovar'));
        await waitFor(() => expect(removerPedido).toHaveBeenCalledWith('ped_1'));
        expect(enviarEnsinamento).not.toHaveBeenCalled();
    });
});

describe('Grimório Supremo com modelos - jogador', () => {
    it('não vê modelo não liberado nem os controles de modelo', () => {
        montar({ isMestre: false, meuNome: 'Aluno' });
        expect(screen.queryByText('Chama Comum')).toBeNull();
        expect(screen.queryByText('📐 Criar modelo genérico')).toBeNull();
    });
    it('vê o modelo liberado e solicita com a chave do modelo', async () => {
        montar({ isMestre: false, meuNome: 'Aluno', liberacoes: { [CHAVE]: { todos: true } } });
        expect(screen.queryByText('✏️ Editar')).toBeNull();
        expect(screen.queryByText('🗑️ Apagar')).toBeNull();
        fireEvent.click(screen.getByText('Solicitar'));
        await waitFor(() => expect(criarPedido).toHaveBeenCalled());
        expect(criarPedido.mock.calls[0][0]).toMatchObject({ de: 'Aluno', chave: CHAVE });
    });
});
