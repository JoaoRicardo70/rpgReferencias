import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import EditorBuffs from './EditorBuffs';

afterEach(() => cleanup());

const atr = () => screen.getByLabelText('Atributo do buff');
const prop = () => screen.getByLabelText('Propriedade do buff');
const valor = () => screen.getByLabelText('Valor do buff');
const opcoes = (s) => [...s.options].map(o => o.value);
function montar(comPoderDireto, buffs = []) {
    const onChange = vi.fn();
    render(<EditorBuffs buffs={buffs} onChange={onChange} {...(comPoderDireto ? { comPoderDireto: true } : {})} />);
    return onChange;
}
function adicionar(p, v) {
    fireEvent.change(atr(), { target: { value: 'poder_direto' } });
    fireEvent.change(prop(), { target: { value: p } });
    fireEvent.change(valor(), { target: { value: v } });
    fireEvent.click(screen.getByRole('button', { name: /Buff$/ }));
}

describe('EditorBuffs — comPoderDireto', () => {
    it('sem a prop, poder_direto não é oferecido', () => {
        montar(false);
        expect(opcoes(atr())).not.toContain('poder_direto');
    });
    it('com a prop, oferece poder_direto só com as propriedades de multiplicador', () => {
        montar(true);
        expect(opcoes(atr())).toContain('poder_direto');
        fireEvent.change(atr(), { target: { value: 'poder_direto' } });
        expect(opcoes(prop())).toEqual(['mbase', 'mgeral', 'mformas', 'mabs', 'munico']);
        expect(prop().value).toBe('mbase');
    });
    it.each([['mgeral', '10', 10], ['mabs', '-2', -2], ['mgeral', '0.5', 0.5], ['munico', '1.23456', 1.235]])('grava %s %s', (p, v, esperado) => {
        const onChange = montar(true);
        adicionar(p, v);
        expect(onChange).toHaveBeenCalledWith([{ nome: '', atributo: 'poder_direto', propriedade: p, valor: esperado }]);
    });
    it.each(['0', '-1'])('munico %s não entra', (v) => {
        const onChange = montar(true);
        adicionar('munico', v);
        expect(onChange).not.toHaveBeenCalled();
    });
    it('mantém os buffs que já havia e mostra o de Poder direto', () => {
        const ja = { nome: '', atributo: 'poder_direto', propriedade: 'mgeral', valor: 10 };
        const onChange = montar(true, [ja]);
        expect(screen.getByText('poder direto (mgeral) +10x')).toBeTruthy();
        adicionar('mabs', '2');
        expect(onChange.mock.calls[0][0][0]).toBe(ja);
        expect(onChange.mock.calls[0][0]).toHaveLength(2);
    });
});
