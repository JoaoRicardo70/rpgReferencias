import React from 'react';
import { render, screen, cleanup, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/concessaoCapacidades', () => ({ darCapacidade: vi.fn(), ensinarCapacidade: vi.fn() }));

import ConcederPainel from './ConcederPainel';
import useStore from '../../stores/useStore';
import { darCapacidade, ensinarCapacidade } from '../../services/concessaoCapacidades';

const item = (extra = {}) => ({ id: 1, nome: 'Chama', categoria: 'habilidade', ...extra });
const capDe = (it, tipo = 'poder') => ({ chave: 'k', dono: 'Heroi', tipo, nome: it.nome, item: it, copiavel: true });
const chip = (n) => screen.getByRole('button', { name: new RegExp(n) });
const clicar = (texto) => fireEvent.click(screen.getByText(texto));
const racial = item({ categoria: 'habilidadeRaca', racasAcesso: ['dragao'] });

beforeEach(() => {
    vi.clearAllMocks();
    darCapacidade.mockResolvedValue({ dados: ['Aluno'], falhas: [] });
    ensinarCapacidade.mockResolvedValue({ dados: ['Aluno'], falhas: [] });
    useStore.setState({
        isMestre: true, meuNome: 'Narrador', minhaFicha: {},
        cenario: { racas: [{ id: 'dragao', nome: 'Dragao' }] },
        personagens: {
            Capanga: { isNPC: true, poderes: [] },
            Heroi: { poderes: [racial] },
            Aluno: { poderes: [], bio: { raca: 'Humano' } },
            Veterano: { poderes: [{ nome: 'chama' }] },
        },
    });
});
afterEach(() => cleanup());

describe('ConcederPainel', () => {
    it('lista destinatários sem o dono, NPC por último, e desabilita quem já tem', () => {
        render(<ConcederPainel cap={capDe(item())} />);
        const nomes = [...screen.getByRole('group', { name: 'Quem vai receber' }).querySelectorAll('button')].map(b => b.textContent);
        expect(nomes).toEqual(['Aluno', 'Veterano ✔', '👹 Capanga']);
        expect(chip('Veterano').disabled).toBe(true);
    });
    it('botões desabilitados sem destinatário', () => {
        render(<ConcederPainel cap={capDe(item())} />);
        expect(screen.getByText('🎁 Dar agora').disabled).toBe(true);
        expect(screen.getByText('🎓 Ensinar (oferta)').disabled).toBe(true);
    });
    it('sem avisos dá direto, com nível padrão quando o campo está vazio', async () => {
        render(<ConcederPainel cap={capDe(item())} />);
        fireEvent.click(chip('Aluno'));
        fireEvent.change(screen.getByLabelText('Maestria inicial'), { target: { value: '' } });
        clicar('🎁 Dar agora');
        await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Entregue a Aluno'));
        expect(darCapacidade.mock.calls[0][0]).toMatchObject({ nivel: 50, alvos: ['Aluno'], excecaoConfirmada: false });
        expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    it('envia apenas Formas/Modos marcados, estágio máximo e nível', async () => {
        const comFormas = item({
            estagios: { habilitado: true, maximo: 5 },
            formas: [{ nome: 'F1', configs: [{ nome: 'ModoA' }, { nome: 'ModoB' }] }, { nome: 'F2' }],
        });
        render(<ConcederPainel cap={capDe(comFormas)} />);
        fireEvent.click(chip('Aluno'));
        fireEvent.click(screen.getByLabelText('ModoA'));
        fireEvent.click(screen.getByLabelText('F2'));
        fireEvent.change(screen.getByLabelText('Estágio máximo'), { target: { value: '2' } });
        fireEvent.change(screen.getByLabelText('Maestria inicial'), { target: { value: '15' } });
        clicar('🎓 Ensinar (oferta)');
        await waitFor(() => expect(ensinarCapacidade).toHaveBeenCalled());
        const a = ensinarCapacidade.mock.calls[0][0];
        expect(a.item.formas).toEqual([{ nome: 'F1', configs: [{ nome: 'ModoB' }] }]);
        expect(a.item.estagios.maximo).toBe(2);
        expect(a.nivel).toBe('15');
    });
    it('Infinity pede confirmação; Cancelar não faz nada; Confirmar executa', async () => {
        render(<ConcederPainel cap={capDe(item({ categoria: 'infinity' }))} />);
        fireEvent.click(chip('Aluno'));
        clicar('🎁 Dar agora');
        expect(screen.getByRole('alertdialog').textContent).toContain('Aluno: Infinity será liberado');
        clicar('Cancelar');
        expect(darCapacidade).not.toHaveBeenCalled();
        clicar('🎁 Dar agora');
        clicar('Confirmar');
        await waitFor(() => expect(darCapacidade).toHaveBeenCalledTimes(1));
        await waitFor(() => expect(screen.getByRole('status')).toBeTruthy());
    });
    it('mudar destinatário fecha a confirmação pendente', () => {
        render(<ConcederPainel cap={capDe(item({ categoria: 'ocular' }))} />);
        fireEvent.click(chip('Aluno'));
        clicar('🎁 Dar agora');
        fireEvent.click(chip('Capanga'));
        expect(screen.queryByRole('alertdialog')).toBeNull();
    });
    it('Raça sem acesso: Dar confirma exceção; Ensinar não oferece exceção', async () => {
        render(<ConcederPainel cap={capDe(racial)} />);
        fireEvent.click(chip('Aluno'));
        clicar('🎁 Dar agora');
        expect(screen.getByRole('alertdialog').textContent).toContain('exceção');
        expect(darCapacidade).not.toHaveBeenCalled();
        clicar('Confirmar');
        await waitFor(() => expect(screen.getByRole('status')).toBeTruthy());
        expect(darCapacidade.mock.calls[0][0].excecaoConfirmada).toBe(true);
        fireEvent.click(chip('Aluno'));
        clicar('🎓 Ensinar (oferta)');
        await waitFor(() => expect(ensinarCapacidade).toHaveBeenCalled());
        expect(ensinarCapacidade.mock.calls[0][0].excecaoConfirmada).toBe(false);
        await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Oferta enviada'));
    });
    it('trava durante o envio: segundo clique não repete', async () => {
        let soltar;
        darCapacidade.mockReturnValue(new Promise(r => { soltar = r; }));
        render(<ConcederPainel cap={capDe(item())} />);
        fireEvent.click(chip('Aluno'));
        const b = screen.getByText('🎁 Dar agora');
        fireEvent.click(b); fireEvent.click(b);
        expect(darCapacidade).toHaveBeenCalledTimes(1);
        expect(b.disabled).toBe(true);
        await act(async () => soltar({ dados: [], falhas: [{ nome: 'Aluno', erro: 'já tem' }] }));
        expect(screen.getByRole('status').textContent).toBe('Não foi: Aluno (já tem).');
    });
    it('exceção do serviço mostra mensagem e destrava', async () => {
        darCapacidade.mockRejectedValueOnce(new Error('rede'));
        render(<ConcederPainel cap={capDe(item())} />);
        fireEvent.click(chip('Aluno'));
        clicar('🎁 Dar agora');
        await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Não consegui concluir'));
        expect(screen.getByText('🎁 Dar agora').disabled).toBe(false);
    });
    it('técnica usa "Nível de aprendizado" e não mostra Formas/estágio', () => {
        render(<ConcederPainel cap={capDe({ nome: 'Raio' }, 'tecnica')} />);
        expect(screen.getByLabelText('Nível de aprendizado')).toBeTruthy();
        expect(screen.queryByText('Formas que vão')).toBeNull();
        expect(screen.queryByLabelText('Estágio máximo')).toBeNull();
    });
});
