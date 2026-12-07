import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import FormasEditor from './FormasEditor';

afterEach(() => cleanup());

const forma = (extra = {}) => ({ id: 'f1', nome: 'Névoa', acumulaFormaBase: true, configs: [{ id: 'c1', nome: 'Padrão', efeitos: [], efeitosPassivos: [] }], ...extra });
const montar = (props) => {
    const onSalvarForma = vi.fn();
    render(<FormasEditor formas={[forma()]} onSalvarForma={onSalvarForma} onAtivarForma={() => {}} onDeletarForma={() => {}} {...props} />);
    fireEvent.click(screen.getByRole('button', { name: /FORMAS MÍSTICAS/ }));
    return onSalvarForma;
};
const editar = () => fireEvent.click(screen.getByRole('button', { name: 'EDITAR' }));
const salvar = () => fireEvent.click(screen.getByRole('button', { name: /SALVAR|FORJAR FORMA|GRAVAR/i }));
const liga = () => screen.queryByRole('checkbox', { name: /Esta Forma é um Genjutsu/ });

describe('FormasEditor - Genjutsu', () => {
    it('sem comGenjutsu não mostra campos nem selo, e preserva o genjutsu ao salvar', () => {
        const onSalvar = montar({ formas: [forma({ genjutsu: { rank: 5, sentidos: ['visao'] } })] });
        expect(screen.queryByText(/Genjutsu/)).toBeNull();
        editar();
        expect(liga()).toBeNull();
        salvar();
        expect(onSalvar.mock.calls[0][0].genjutsu).toEqual({ rank: 5, sentidos: ['visao'] });
    });
    it('com comGenjutsu mostra o selo com o Rank', () => {
        montar({ comGenjutsu: true, formas: [forma({ genjutsu: { rank: 99, sentidos: [] } })] });
        expect(screen.getByText(/Genjutsu · Rank 10/)).toBeTruthy();
    });
    it('marcar, ajustar Rank e Sentidos e salvar grava na Forma, sem maestria', () => {
        const onSalvar = montar({ comGenjutsu: true });
        editar();
        fireEvent.click(liga());
        fireEvent.change(screen.getByLabelText('Rank do Genjutsu'), { target: { value: '8' } });
        fireEvent.click(screen.getByRole('button', { name: /Audição/ }));
        expect(screen.queryByLabelText('Maestria do Genjutsu')).toBeNull();
        expect(screen.getByText(/enquanto esta Forma estiver ligada/)).toBeTruthy();
        salvar();
        expect(onSalvar.mock.calls[0][0].genjutsu).toEqual({ rank: 8, sentidos: ['visao'] });
    });
    it('desmarcar remove a chave genjutsu da Forma salva', () => {
        const onSalvar = montar({ comGenjutsu: true, formas: [forma({ genjutsu: { rank: 2, sentidos: [] } })] });
        editar();
        fireEvent.click(liga());
        salvar();
        expect('genjutsu' in onSalvar.mock.calls[0][0]).toBe(false);
    });
    it('cancelar não grava nem altera a Forma original', () => {
        const original = forma();
        const onSalvar = montar({ comGenjutsu: true, formas: [original] });
        editar();
        fireEvent.click(liga());
        fireEvent.click(screen.getByRole('button', { name: /CANCELAR/i }));
        expect(onSalvar).not.toHaveBeenCalled();
        expect('genjutsu' in original).toBe(false);
    });
});
