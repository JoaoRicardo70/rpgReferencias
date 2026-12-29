import React, { useState } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import SemDefesaCampos from './SemDefesaCampos';

afterEach(() => cleanup());

describe('SemDefesaCampos', () => {
    const caixa = (nome) => screen.getByRole('checkbox', { name: nome });
    it('marca e desmarca devolvendo só o que está ligado', () => {
        const onChange = vi.fn();
        function Caso() { const [v, setV] = useState({}); return <SemDefesaCampos valor={v} onChange={x => { onChange(x); setV(x); }} />; }
        render(<Caso />);
        fireEvent.click(caixa('Indesviável'));
        expect(onChange).toHaveBeenLastCalledWith({ indesviavel: true });
        fireEvent.click(caixa('Imbloqueável'));
        expect(onChange).toHaveBeenLastCalledWith({ indesviavel: true, imbloqueavel: true });
        fireEvent.click(caixa('Indesviável'));
        expect(onChange).toHaveBeenLastCalledWith({ imbloqueavel: true });
        fireEvent.click(caixa('Imbloqueável'));
        expect(onChange).toHaveBeenLastCalledWith({});
    });
    it('rótulos acessíveis: grupo com nome padrão ou o título; valor ausente = desmarcadas', () => {
        render(<SemDefesaCampos onChange={() => {}} />);
        expect(screen.getByRole('group', { name: 'Defesas que o golpe ignora' })).toBeTruthy();
        expect(caixa('Indesviável').checked).toBe(false);
        expect(caixa('Imbloqueável').checked).toBe(false);
        cleanup();
        render(<SemDefesaCampos valor={{ imbloqueavel: true }} onChange={() => {}} titulo="Só neste golpe" />);
        expect(screen.getByRole('group', { name: 'Só neste golpe' })).toBeTruthy();
        expect(caixa('Imbloqueável').checked).toBe(true);
    });
});
