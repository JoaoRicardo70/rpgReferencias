import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/agarrao', () => ({ pedirArremessoDoAgarrado: vi.fn(() => ''), soltar: vi.fn(() => ({ stacks: 1 })), avisarAgarrao: vi.fn() }));

import useStore from '../../stores/useStore';
import { pedirArremessoDoAgarrado, soltar, avisarAgarrao } from '../../services/agarrao';
import BarraAgarrao from './BarraAgarrao';

const preso = (fonte, stacks = 1) => ({ condicoes: [{ id: 'agarrado', stacks, fonte }] });
const montar = ({ meuNome = 'Alice', isMestre = false, minhaFicha = {}, personagens = { Bruno: preso('Alice'), Carla: preso('Golem', 3) } } = {}) => {
    act(() => { useStore.setState({ meuNome, isMestre, minhaFicha, personagens }); });
    return render(<BarraAgarrao />);
};
const botao = (name) => screen.getByRole('button', { name });

beforeEach(() => vi.clearAllMocks());
afterEach(() => { cleanup(); act(() => { useStore.setState({ personagens: {}, minhaFicha: {} }); }); });

describe('BarraAgarrao', () => {
    it('jogador vê só os próprios agarrões', () => {
        const { container } = montar();
        expect(screen.getAllByRole('region')).toHaveLength(1);
        expect(container.textContent).toContain('Alice segura Bruno');
        expect(container.textContent).not.toContain('Golem');
    });
    it('Mestre vê todos, com firmeza', () => {
        const { container } = montar({ meuNome: 'Mestre1', isMestre: true });
        expect(screen.getAllByRole('region')).toHaveLength(2);
        expect(container.textContent).toContain('Golem segura Carla com firmeza');
    });
    it('usa a minha ficha atual quando sou o agarrado (Mestre)', () => {
        montar({ meuNome: 'Orc', isMestre: true, minhaFicha: preso('Alice'), personagens: {} });
        expect(screen.getByRole('region', { name: 'Agarrão em Orc' })).toBeTruthy();
    });
    it('sem agarrões ou sem nome: nada', () => {
        expect(montar({ personagens: {} }).container.textContent).toBe('');
        cleanup();
        expect(montar({ meuNome: '' }).container.textContent).toBe('');
    });
    it('recolher e expandir', () => {
        montar();
        fireEvent.click(botao(/Agarrões \(1\)/));
        expect(screen.queryByRole('region')).toBeNull();
        fireEvent.click(botao(/Agarrões/));
        expect(screen.getByRole('region')).toBeTruthy();
    });
    it('Arremessar envia a direção escolhida', () => {
        montar();
        fireEvent.change(screen.getByLabelText('Direção do arremesso de Bruno'), { target: { value: 'chao' } });
        fireEvent.click(botao(/💥 Arremessar/));
        expect(pedirArremessoDoAgarrado).toHaveBeenCalledWith({ atacante: 'Alice', alvo: 'Bruno', direcao: 'chao' });
        expect(screen.queryByRole('status')).toBeNull();
    });
    it('mostra o motivo quando não sai', () => {
        pedirArremessoDoAgarrado.mockReturnValueOnce('Alice não tem Ação sobrando neste turno.');
        montar();
        fireEvent.click(botao(/💥 Arremessar/));
        expect(screen.getByRole('status').textContent).toContain('não tem Ação');
    });
    it('Soltar avisa só se soltou de fato', () => {
        montar();
        fireEvent.click(botao('Soltar'));
        expect(soltar).toHaveBeenCalledWith('Bruno');
        expect(avisarAgarrao).toHaveBeenCalledWith('✊ Alice soltou Bruno.', ['Alice', 'Bruno']);
        vi.clearAllMocks();
        soltar.mockReturnValueOnce(null);
        fireEvent.click(botao('Soltar'));
        expect(avisarAgarrao).not.toHaveBeenCalled();
    });
});
