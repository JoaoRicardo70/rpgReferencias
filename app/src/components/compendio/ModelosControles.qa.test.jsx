import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/registro-sync', () => ({
    salvarModelo: vi.fn(() => Promise.resolve(true)),
    removerModelo: vi.fn(() => Promise.resolve(true)),
    definirLiberacao: vi.fn(() => Promise.resolve(true)),
}));

import { NovoModelo, TornarGenerica, AcoesModelo } from './ModelosControles';
import { salvarModelo, removerModelo, definirLiberacao } from '../../services/registro-sync';
import { capacidadeDoModelo } from '../../core/modelosCapacidade';

const poder = (extra = {}) => ({ nome: 'Chama', categoria: 'habilidade', descricao: 'Fogo.', ...extra });
const modelo = (id = 'mod_1', item = poder()) => ({ id, tipo: 'poder', item, criadoEm: 1, atualizadoEm: 1 });
const capFicha = (item = poder()) => ({ chave: 'Heroi__poder__1', dono: 'Heroi', tipo: 'poder', nome: item.nome, item });
const clicar = (t) => fireEvent.click(screen.getByText(t));
const digitar = (rotulo, value) => fireEvent.change(screen.getByLabelText(rotulo), { target: { value } });
const status = () => screen.getByRole('status').textContent;

beforeEach(() => { vi.clearAllMocks(); });
afterEach(() => cleanup());

describe('NovoModelo', () => {
    const abrir = (modelos = {}) => { render(<NovoModelo modelos={modelos} />); clicar('📐 Criar modelo genérico'); };

    it('cria um modelo em branco, sem dono, e limpa o formulário', async () => {
        abrir();
        digitar('Nome do modelo', '  Golpe  ');
        digitar('Categoria do modelo', 'forma');
        digitar('Descrição do modelo', 'Versão comum');
        clicar('Criar');
        await waitFor(() => expect(status()).toContain('Modelo "Golpe" criado'));
        const m = salvarModelo.mock.calls[0][0];
        expect(m.id).toMatch(/^mod_/);
        expect(m.tipo).toBe('poder');
        expect(m.item).toMatchObject({ nome: 'Golpe', categoria: 'forma', descricao: 'Versão comum' });
        expect(m.item).not.toHaveProperty('armaVinculada');
        expect(m).not.toHaveProperty('dono');
        expect(screen.getByLabelText('Nome do modelo').value).toBe('');
    });
    it('não oferece Singularidade nem Habilidade de Raça', () => {
        abrir();
        const opcoes = [...screen.getByLabelText('Categoria do modelo').options].map(o => o.value);
        expect(opcoes).toEqual(['habilidade', 'forma', 'poder', 'ocular', 'infinity']);
    });
    it('botão desabilitado com nome vazio ou só espaços', () => {
        abrir();
        digitar('Nome do modelo', '   ');
        expect(screen.getByText('Criar').disabled).toBe(true);
    });
    it('nome repetido avisa e não grava', async () => {
        abrir({ mod_1: modelo() });
        digitar('Nome do modelo', 'chama');
        clicar('Criar');
        await waitFor(() => expect(status()).toContain('Já existe o modelo'));
        expect(salvarModelo).not.toHaveBeenCalled();
    });
    it('falha de gravação avisa e mantém o que foi digitado', async () => {
        salvarModelo.mockResolvedValueOnce(false);
        abrir();
        digitar('Nome do modelo', 'Golpe');
        clicar('Criar');
        await waitFor(() => expect(status()).toContain('Não consegui gravar'));
        expect(screen.getByLabelText('Nome do modelo').value).toBe('Golpe');
    });
});

describe('TornarGenerica', () => {
    it('sem modelo de mesmo nome grava direto, sem dados do dono', async () => {
        render(<TornarGenerica cap={capFicha(poder({ maestria: 80, notasIA: 'x', armaVinculada: 'a', pasta: 'p', ensinadoPor: 'Aluno' }))} modelos={{}} />);
        clicar('📐 Tornar genérica');
        await waitFor(() => expect(status()).toBe('✔ Modelo criado.'));
        const item = salvarModelo.mock.calls[0][0].item;
        ['maestria', 'notasIA', 'armaVinculada', 'pasta', 'ensinadoPor'].forEach(k => expect(item).not.toHaveProperty(k));
        expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    it.each([['singularidade'], ['habilidadeRaca']])('não aparece para %s', (categoria) => {
        const { container } = render(<TornarGenerica cap={capFicha(poder({ categoria }))} modelos={{}} />);
        expect(container.innerHTML).toBe('');
    });
    it('com modelo existente pede confirmação; Cancelar não grava', () => {
        render(<TornarGenerica cap={capFicha()} modelos={{ mod_1: modelo() }} />);
        clicar('📐 Atualizar modelo');
        expect(screen.getByRole('alertdialog').textContent).toContain('versão de Heroi');
        expect(salvarModelo).not.toHaveBeenCalled();
        clicar('Cancelar');
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(salvarModelo).not.toHaveBeenCalled();
    });
    it('Substituir grava no mesmo id', async () => {
        render(<TornarGenerica cap={capFicha(poder({ descricao: 'Nova' }))} modelos={{ mod_1: modelo() }} />);
        clicar('📐 Atualizar modelo');
        clicar('Substituir');
        await waitFor(() => expect(status()).toBe('✔ Modelo atualizado.'));
        expect(salvarModelo.mock.calls[0][0]).toMatchObject({ id: 'mod_1', criadoEm: 1, item: { descricao: 'Nova' } });
    });
    it('modelo apagado com a confirmação aberta: não quebra e o diálogo some', () => {
        const { rerender } = render(<TornarGenerica cap={capFicha()} modelos={{ mod_1: modelo() }} />);
        clicar('📐 Atualizar modelo');
        expect(() => rerender(<TornarGenerica cap={capFicha()} modelos={{}} />)).not.toThrow();
        expect(screen.queryByRole('alertdialog')).toBeNull();
        expect(screen.getByText('📐 Tornar genérica')).toBeTruthy();
        expect(salvarModelo).not.toHaveBeenCalled();
    });
    it('falha de gravação avisa', async () => {
        salvarModelo.mockResolvedValueOnce(false);
        render(<TornarGenerica cap={capFicha()} modelos={{}} />);
        clicar('📐 Tornar genérica');
        await waitFor(() => expect(status()).toContain('Não consegui gravar'));
    });
});

describe('AcoesModelo', () => {
    const montar = (m = modelo(), extras = {}) => {
        const modelos = { [m.id]: m, ...extras };
        return render(<AcoesModelo cap={capacidadeDoModelo(m)} modelos={modelos} />);
    };

    it('editar mantém a descrição longa inteira (o catálogo corta em 600)', async () => {
        const longa = 'abcde '.repeat(400).trim();
        montar(modelo('mod_1', poder({ descricao: longa })));
        clicar('✏️ Editar');
        expect(screen.getByLabelText('Nova descrição do modelo').value).toBe(longa);
        digitar('Novo nome do modelo', 'Chama II');
        clicar('Salvar');
        await waitFor(() => expect(salvarModelo).toHaveBeenCalled());
        expect(salvarModelo.mock.calls[0][0].item).toMatchObject({ nome: 'Chama II', descricao: longa });
    });
    it('descrição maior que o limite do campo (vinda de uma ficha) não é cortada ao renomear', async () => {
        const enorme = 'z'.repeat(5000);
        montar(modelo('mod_1', poder({ descricao: enorme })));
        clicar('✏️ Editar');
        digitar('Novo nome do modelo', 'Outro');
        clicar('Salvar');
        await waitFor(() => expect(salvarModelo).toHaveBeenCalled());
        expect(salvarModelo.mock.calls[0][0].item.descricao).toBe(enorme);
    });
    it('salvar preserva mecânica, id e criadoEm, e fecha o formulário', async () => {
        montar(modelo('mod_1', poder({ efeitos: [{ valor: 3 }], formas: [{ nome: 'F' }] })));
        clicar('✏️ Editar');
        clicar('Salvar');
        await waitFor(() => expect(screen.queryByLabelText('Novo nome do modelo')).toBeNull());
        expect(salvarModelo.mock.calls[0][0]).toMatchObject({ id: 'mod_1', criadoEm: 1, item: { efeitos: [{ valor: 3 }], formas: [{ nome: 'F' }] } });
    });
    it('renomear para nome já usado avisa e não grava', async () => {
        montar(modelo(), { mod_2: modelo('mod_2', poder({ nome: 'Gelo' })) });
        clicar('✏️ Editar');
        digitar('Novo nome do modelo', 'gelo');
        clicar('Salvar');
        await waitFor(() => expect(status()).toContain('Já existe'));
        expect(salvarModelo).not.toHaveBeenCalled();
    });
    it('apagar pede confirmação; Cancelar não apaga', () => {
        montar();
        clicar('🗑️ Apagar');
        clicar('Cancelar');
        expect(removerModelo).not.toHaveBeenCalled();
        expect(definirLiberacao).not.toHaveBeenCalled();
    });
    it('apagar remove o modelo e a liberação', async () => {
        montar();
        clicar('🗑️ Apagar');
        clicar('Apagar');
        await waitFor(() => expect(definirLiberacao).toHaveBeenCalledWith('modelo__mod_1', null));
        expect(removerModelo).toHaveBeenCalledWith('mod_1');
    });
    it('a liberação ainda é apagada se a linha sumir antes de o servidor responder', async () => {
        let soltar;
        removerModelo.mockReturnValueOnce(new Promise(r => { soltar = r; }));
        const { unmount } = montar();
        clicar('🗑️ Apagar');
        clicar('Apagar');
        unmount();
        await act(async () => soltar(true));
        expect(definirLiberacao).toHaveBeenCalledWith('modelo__mod_1', null);
    });
    it('se não conseguir apagar, mantém a liberação e avisa', async () => {
        removerModelo.mockResolvedValueOnce(false);
        montar();
        clicar('🗑️ Apagar');
        clicar('Apagar');
        await waitFor(() => expect(status()).toContain('Não consegui gravar'));
        expect(definirLiberacao).not.toHaveBeenCalled();
    });
});
