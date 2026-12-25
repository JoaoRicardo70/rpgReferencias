import React from 'react';
import { render, cleanup, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../services/livrar', () => ({ resolverTentativa: vi.fn(), enviarDica: vi.fn() }));

import PresosMestre from './PresosMestre';
import { resolverTentativa, enviarDica } from '../../services/livrar';

const preso = (extra = {}) => ({ nome: 'Heroi', estados: [{ id: 'agarrado', stacks: 1, fonte: 'Goblin' }], tentativa: null, instinto: false, dica: '', ...extra });
const tentativa = { id: 'l', estado: 'agarrado', teste: 'forca', total: 17, instinto: true };
const botao = (name) => screen.getByRole('button', { name });
const campo = () => screen.getByLabelText('Dica do Instinto para Heroi');
beforeEach(() => vi.clearAllMocks());
afterEach(() => cleanup());

describe('PresosMestre', () => {
    it('lista vazia não desenha nada', () => expect(render(<PresosMestre presos={[]} />).container.textContent).toBe(''));
    it('tentativa: mostra o total e os dois botões decidem', () => {
        const { container } = render(<PresosMestre presos={[preso({ tentativa })]} />);
        expect(container.textContent).toContain('(Goblin)');
        expect(screen.getByRole('status').textContent).toContain('17 (com o Instinto)');
        fireEvent.click(botao(/Se soltou/));
        expect(resolverTentativa).toHaveBeenLastCalledWith('Heroi', true);
        fireEvent.click(botao('Continua preso'));
        expect(resolverTentativa).toHaveBeenLastCalledWith('Heroi', false);
        expect(screen.queryByRole('textbox')).toBeNull();
    });
    it('dica: botão desligado sem mudança; envia o texto digitado', () => {
        render(<PresosMestre presos={[preso({ instinto: true })]} />);
        expect(botao('Enviar dica').disabled).toBe(true);
        expect(campo().maxLength).toBe(200);
        fireEvent.change(campo(), { target: { value: 'gire' } });
        fireEvent.click(botao('Enviar dica'));
        expect(enviarDica).toHaveBeenCalledWith('Heroi', 'gire');
    });
    it('apagar uma dica já enviada', () => {
        render(<PresosMestre presos={[preso({ instinto: true, dica: 'velha' })]} />);
        expect(botao('Enviar dica').disabled).toBe(true);
        fireEvent.change(campo(), { target: { value: '' } });
        fireEvent.click(botao('Apagar dica'));
        expect(enviarDica).toHaveBeenCalledWith('Heroi', '');
    });
    it('o campo acompanha a dica que muda por fora', () => {
        const r = render(<PresosMestre presos={[preso({ instinto: true, dica: 'a' })]} />);
        r.rerender(<PresosMestre presos={[preso({ instinto: true, dica: '' })]} />);
        expect(campo().value).toBe('');
    });
});
