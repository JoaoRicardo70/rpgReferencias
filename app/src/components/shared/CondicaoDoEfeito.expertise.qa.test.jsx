import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import { describe, it, expect, afterEach } from 'vitest';
import CondicaoDoEfeito from './CondicaoDoEfeito';

afterEach(cleanup);
const opcoes = (atributo) => {
    render(<CondicaoDoEfeito atributo={atributo} propriedade="base" quando="" onQuando={() => {}} escopo="" onEscopo={() => {}} />);
    return Array.from(screen.getByLabelText('Escopo do efeito').options).map(o => o.value);
};

describe('CondicaoDoEfeito: escopo de expertise', () => {
    it('expertise so oferece o padrao e testes', () => {
        expect(opcoes('expertise')).toEqual(['', 'teste', 'teste:']);
    });
    it('vantagem continua com todas', () => {
        expect(opcoes('vantagem')).toEqual(['', 'ataque', 'teste', 'teste:', 'tudo']);
    });
    it('nao_me_movi esta no seletor de condicao', () => {
        render(<CondicaoDoEfeito atributo="acerto" propriedade="base" quando="nao_me_movi" onQuando={() => {}} escopo="" onEscopo={() => {}} />);
        expect(screen.getByLabelText('Condição do efeito').value).toBe('nao_me_movi');
    });
});
