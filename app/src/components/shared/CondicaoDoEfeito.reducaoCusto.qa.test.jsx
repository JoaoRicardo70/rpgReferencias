import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import CondicaoDoEfeito from './CondicaoDoEfeito';

afterEach(cleanup);
const ROTULO = 'Em quais técnicas a Redução de Custo vale';
const montar = (props = {}) => {
    const onQuando = vi.fn();
    const onEscopo = vi.fn();
    render(<CondicaoDoEfeito atributo="todas_energias" propriedade="reducaocusto" quando="" onQuando={onQuando} escopo="" onEscopo={onEscopo} {...props} />);
    return { onQuando, onEscopo };
};

describe('CondicaoDoEfeito com propriedade reducaocusto', () => {
    it.each(['todas_energias', 'aura', 'mana'])('%s mostra "Nas técnicas de", sem "Quando"', (atributo) => {
        montar({ atributo });
        expect(screen.getByText('Nas técnicas de')).toBeTruthy();
        expect(screen.getByLabelText(ROTULO).value).toBe('');
        expect(screen.queryByText('Quando')).toBeNull();
    });
    it('escolher Yin chama onEscopo', () => {
        const { onEscopo, onQuando } = montar();
        fireEvent.change(screen.getByLabelText(ROTULO), { target: { value: 'pol:yin' } });
        expect(onEscopo).toHaveBeenCalledWith('pol:yin');
        expect(onQuando).not.toHaveBeenCalled();
    });
    it('valor gravado aparece selecionado', () => {
        montar({ escopo: 'cat:elementos-basicos' });
        expect(screen.getByLabelText(ROTULO).value).toBe('cat:elementos-basicos');
    });
    it.each(['tipo:projetil', 'dano:cortante', 'ataque'])('sobra "%s" aparece como "Todas as técnicas"', (escopo) => {
        montar({ escopo });
        expect(screen.getByLabelText(ROTULO).value).toBe('');
    });
    it('não oferece tipo de ataque nem de dano', () => {
        montar();
        const valores = [...screen.getByLabelText(ROTULO).querySelectorAll('option')].map(o => o.value);
        expect(valores.some(v => /^(tipo|dano):/.test(v))).toBe(false);
    });
    it('outra propriedade não mostra o seletor', () => {
        montar({ propriedade: 'base' });
        expect(screen.queryByLabelText(ROTULO)).toBeNull();
    });
});
