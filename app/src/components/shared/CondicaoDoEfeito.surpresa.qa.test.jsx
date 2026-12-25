import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import CondicaoDoEfeito from './CondicaoDoEfeito';

afterEach(cleanup);

const montar = (props = {}) => {
    const onQuando = vi.fn();
    const r = render(<CondicaoDoEfeito atributo="desvantagem_atacante" propriedade="base" quando="" onQuando={onQuando} escopo="" onEscopo={() => {}} {...props} />);
    return { onQuando, ...r };
};
const seletor = () => screen.getByLabelText('Condição do efeito');
const valores = () => Array.from(seletor().options).map(o => o.value);

describe('CondicaoDoEfeito: ataque_surpresa', () => {
    it('aparece em desvantagem_atacante e envia o id puro', () => {
        const { onQuando } = montar();
        expect(valores()).toContain('ataque_surpresa');
        fireEvent.change(seletor(), { target: { value: 'ataque_surpresa' } });
        expect(onQuando).toHaveBeenLastCalledWith('ataque_surpresa');
    });
    it.each(['vantagem', 'dano_dados', 'acerto', 'sentir_presenca'])('não aparece em %s', (atributo) => {
        montar({ atributo });
        expect(valores()).not.toContain('ataque_surpresa');
    });
    it('se já é a atual, continua selecionada em outro atributo, sem campo extra', () => {
        const { container } = montar({ atributo: 'vantagem', quando: 'ataque_surpresa' });
        expect(seletor().value).toBe('ataque_surpresa');
        expect(container.querySelectorAll('input').length).toBe(0);
    });
});
