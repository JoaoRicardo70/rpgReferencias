import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import CondicaoDoEfeito from './CondicaoDoEfeito';
import AlvoDaReducao from './AlvoDaReducao';

afterEach(cleanup);

const montar = (props = {}) => {
    const onQuando = vi.fn();
    const onEscopo = vi.fn();
    const r = render(<CondicaoDoEfeito atributo="reducao_dano" propriedade="base" quando="" onQuando={onQuando} escopo="" onEscopo={onEscopo} {...props} />);
    return { onQuando, onEscopo, ...r };
};

describe('CondicaoDoEfeito com reducao_dano / reducao_dano_fixa', () => {
    it.each(['reducao_dano', 'reducao_dano_fixa'])('%s mostra "Contra" e nao mostra "Quando" nem "Vale em"', (atributo) => {
        montar({ atributo });
        expect(screen.getByLabelText('Contra qual dano a redução vale')).toBeTruthy();
        expect(screen.getByText('Contra')).toBeTruthy();
        expect(screen.queryByText('Quando')).toBeNull();
        expect(screen.queryByLabelText('Condição do efeito')).toBeNull();
        expect(screen.queryByLabelText('Escopo do efeito')).toBeNull();
    });
    it('escopo vazio mostra "Todo dano"', () => {
        montar();
        expect(screen.getByLabelText('Contra qual dano a redução vale').value).toBe('');
        expect(screen.getByRole('option', { name: 'Todo dano' }).selected).toBe(true);
    });
    it('escolher "Todos: Elementos Avançados" chama onEscopo com o id da categoria', () => {
        const { onEscopo, onQuando } = montar();
        const sel = screen.getByLabelText('Contra qual dano a redução vale');
        expect(screen.getByRole('option', { name: 'Todos: Elementos Avançados' })).toBeTruthy();
        fireEvent.change(sel, { target: { value: 'cat:elementos-avancados' } });
        expect(onEscopo).toHaveBeenCalledWith('cat:elementos-avancados');
        expect(onQuando).not.toHaveBeenCalled();
    });
    it('valor gravado e exibido selecionado (categoria e elemento)', () => {
        const { rerender, onEscopo, onQuando } = montar({ escopo: 'cat:elementos-basicos' });
        expect(screen.getByLabelText('Contra qual dano a redução vale').value).toBe('cat:elementos-basicos');
        rerender(<CondicaoDoEfeito atributo="reducao_dano" quando="" onQuando={onQuando} escopo="fogo" onEscopo={onEscopo} />);
        expect(screen.getByLabelText('Contra qual dano a redução vale').value).toBe('fogo');
    });
    it('sobra de escopo de outro atributo ("ataque", "teste:") aparece como "Todo dano"', () => {
        const { rerender, onEscopo, onQuando } = montar({ escopo: 'ataque' });
        expect(screen.getByLabelText('Contra qual dano a redução vale').value).toBe('');
        rerender(<CondicaoDoEfeito atributo="reducao_dano" quando="" onQuando={onQuando} escopo="teste:" onEscopo={onEscopo} />);
        expect(screen.getByLabelText('Contra qual dano a redução vale').value).toBe('');
    });
    it('os grupos do seletor incluem categorias, tipo de ataque, tipo de dano, polaridade e elementos', () => {
        montar();
        const grupos = [...document.querySelectorAll('optgroup')].map(g => g.label);
        expect(grupos).toEqual(expect.arrayContaining(['Categoria inteira de elementos', 'Tipo de ataque', 'Tipo de Dano', 'Polaridade do elemento', 'Elementos Básicos', 'Cinético']));
    });
    it('vantagem continua com Quando e escopo (regressao) e acerto nao mostra "Contra"', () => {
        const { rerender, onQuando, onEscopo } = montar({ atributo: 'vantagem' });
        expect(screen.getByLabelText('Condição do efeito')).toBeTruthy();
        expect(screen.getByLabelText('Escopo do efeito')).toBeTruthy();
        expect(screen.queryByLabelText('Contra qual dano a redução vale')).toBeNull();
        rerender(<CondicaoDoEfeito atributo="forca" quando="" onQuando={onQuando} escopo="" onEscopo={onEscopo} />);
        expect(document.body.textContent).not.toMatch(/Contra/);
    });
});

describe('AlvoDaReducao isolado', () => {
    it.each(['forca', 'vantagem', '', undefined])('atributo %j nao renderiza nada', (atributo) => {
        const { container } = render(<AlvoDaReducao atributo={atributo} valor="" onChange={() => {}} />);
        expect(container.firstChild).toBeNull();
    });
    it('valor invalido gravado (categoria inexistente) aparece como "Todo dano"', () => {
        render(<AlvoDaReducao atributo="reducao_dano" valor="cat:nao-existe" onChange={() => {}} />);
        expect(screen.getByLabelText('Contra qual dano a redução vale').value).toBe('');
    });
});
