import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import FormasEditor from './FormasEditor';

afterEach(() => cleanup());

const mk = () => [{
    id: 'f1', nome: 'Forma', efeitos: [], efeitosPassivos: [],
    configs: [{ id: 'c1', nome: 'Padrao',
        efeitos: [{ nome: 'A1', atributo: 'forca', propriedade: 'base', valor: '5' }, { nome: 'A2', atributo: 'forca', propriedade: 'base', valor: '6' }],
        efeitosPassivos: [{ nome: 'P1', atributo: 'forca', propriedade: 'base', valor: '7' }] }],
}];

function abrirEditor() {
    render(<FormasEditor formas={mk()} formaAtivaId={null} configAtivaId={null} onSalvarForma={() => {}} onAtivarForma={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /FORMAS MÍSTICAS/ }));
    fireEvent.click(screen.getByRole('button', { name: 'EDITAR' }));
}

describe('FormasEditor - remover efeito pelo teclado', () => {
    it('cada X vira botao focavel com rotulo', () => {
        abrirEditor();
        const xs = screen.getAllByRole('button', { name: 'Remover efeito' });
        expect(xs).toHaveLength(3);
        xs.forEach(x => { expect(x.tabIndex).toBe(0); expect(x.textContent).toBe('X'); });
    });
    it('clique remove o efeito ativo', () => {
        abrirEditor();
        fireEvent.click(screen.getAllByRole('button', { name: 'Remover efeito' })[0]);
        expect(screen.queryByText(/A1/)).toBeNull();
        expect(screen.getByText(/A2/)).toBeTruthy();
    });
    it('Enter remove um efeito ativo', () => {
        abrirEditor();
        fireEvent.keyDown(screen.getAllByRole('button', { name: 'Remover efeito' })[1], { key: 'Enter' });
        expect(screen.queryByText(/A2/)).toBeNull();
        expect(screen.getByText(/A1/)).toBeTruthy();
    });
    it('Espaco remove o efeito passivo', () => {
        abrirEditor();
        fireEvent.keyDown(screen.getAllByRole('button', { name: 'Remover efeito' })[2], { key: ' ' });
        expect(screen.queryByText(/P1/)).toBeNull();
        expect(screen.getAllByRole('button', { name: 'Remover efeito' })).toHaveLength(2);
    });
    it('outra tecla nao remove', () => {
        abrirEditor();
        fireEvent.keyDown(screen.getAllByRole('button', { name: 'Remover efeito' })[0], { key: 'a' });
        expect(screen.getAllByRole('button', { name: 'Remover efeito' })).toHaveLength(3);
    });
});
