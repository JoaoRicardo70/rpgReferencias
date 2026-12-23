import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import CondicaoDoEfeito from './CondicaoDoEfeito';

afterEach(cleanup);

const NOVAS = ['ataque_com_vantagem', 'sneak_attack', 'alvo_nao_agiu'];
const montar = (props = {}) => {
    const onQuando = vi.fn();
    const onEscopo = vi.fn();
    render(<CondicaoDoEfeito atributo="dano_dados" propriedade="base" quando="" onQuando={onQuando} escopo="" onEscopo={onEscopo} {...props} />);
    return { onQuando, onEscopo };
};

describe('CondicaoDoEfeito: condicoes de Sneak Attack', () => {
    it('as tres opcoes aparecem no seletor de um efeito comum', () => {
        montar();
        const valores = Array.from(screen.getByLabelText('Condição do efeito').options).map(o => o.value);
        NOVAS.forEach(id => expect(valores).toContain(id));
    });
    it.each(NOVAS)('escolher %s chama onQuando com o id puro (sem ":")', (id) => {
        const { onQuando } = montar();
        fireEvent.change(screen.getByLabelText('Condição do efeito'), { target: { value: id } });
        expect(onQuando).toHaveBeenCalledTimes(1);
        expect(onQuando).toHaveBeenLastCalledWith(id);
        expect(onQuando.mock.calls[0][0]).not.toContain(':');
    });
    it.each(NOVAS)('com quando=%s o seletor mostra a opcao e nao abre campos de complemento', (id) => {
        const { container } = render(<CondicaoDoEfeito atributo="acerto" quando={id} onQuando={() => {}} escopo="" onEscopo={() => {}} />);
        expect(screen.getByLabelText('Condição do efeito').value).toBe(id);
        expect(container.querySelectorAll('input').length).toBe(0);
        expect(container.querySelectorAll('select').length).toBe(1);
    });
    it('voltar para Sempre limpa a condicao', () => {
        const { onQuando } = montar({ quando: 'sneak_attack' });
        fireEvent.change(screen.getByLabelText('Condição do efeito'), { target: { value: 'sempre' } });
        expect(onQuando).toHaveBeenLastCalledWith('');
    });
    it('multiplicador (mgeral) NAO oferece as tres opcoes', () => {
        montar({ atributo: 'forca', propriedade: 'mgeral' });
        const valores = Array.from(screen.getByLabelText('Condição do efeito').options).map(o => o.value);
        NOVAS.forEach(id => expect(valores).not.toContain(id));
    });
    it('opcoes antigas sem argumento continuam enviando o id puro', () => {
        const { onQuando } = montar();
        fireEvent.change(screen.getByLabelText('Condição do efeito'), { target: { value: 'primeiro_ataque_do_turno' } });
        expect(onQuando).toHaveBeenLastCalledWith('primeiro_ataque_do_turno');
    });
});
