import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';

let fichaMock;
const callSave = vi.fn();
vi.mock('../Ficha Def/FichaAlvoContext', () => ({
    useFichaAtiva: () => ({ ficha: fichaMock, updateFicha: (cb) => cb(fichaMock) }),
    useCallSaveAtivo: () => callSave,
}));

import GenjutsuEditor from './GenjutsuEditor';

afterEach(() => { cleanup(); vi.clearAllMocks(); });
const montar = (item) => {
    fichaMock = { ataquesElementais: [item] };
    const el = <GenjutsuEditor colecao="ataquesElementais" itemId={item.id} />;
    const r = render(el);
    return () => r.rerender(<GenjutsuEditor colecao="ataquesElementais" itemId={item.id} />);
};
const mae = () => screen.getByLabelText('Maestria do Genjutsu');
const g = () => fichaMock.ataquesElementais[0].genjutsu;

describe('GenjutsuEditor - Técnica elemental', () => {
    it('marcar mostra Maestria 0 e a nota de Técnica', () => {
        const re = montar({ id: 1, nome: 'Miragem' });
        fireEvent.click(screen.getByRole('checkbox'));
        re();
        expect(mae().value).toBe('0');
        expect(screen.getByText(/desta Técnica dura até ser quebrada/)).toBeTruthy();
        expect(callSave).toHaveBeenCalled();
    });
    it.each([['65', 65], ['100', 100], ['500', 100], ['-4', 0]])('Maestria %s grava %s', (v, e) => {
        montar({ id: 1, genjutsu: { rank: 2, sentidos: ['tato'] } });
        fireEvent.change(mae(), { target: { value: v } });
        expect(g()).toEqual({ rank: 2, sentidos: ['tato'], maestria: e });
    });
    it('apagar o campo remove a maestria', () => {
        montar({ id: 1, genjutsu: { rank: 2, sentidos: [], maestria: 60 } });
        fireEvent.change(mae(), { target: { value: '' } });
        expect('maestria' in g()).toBe(false);
    });
    it('mudar Rank e Sentidos mantém a maestria', () => {
        const re = montar({ id: 1, genjutsu: { rank: 2, sentidos: [], maestria: 60 } });
        fireEvent.change(screen.getByLabelText('Rank do Genjutsu'), { target: { value: '9' } });
        re();
        fireEvent.click(screen.getByRole('button', { name: /Visão/ }));
        expect(g()).toEqual({ rank: 9, sentidos: ['visao'], maestria: 60 });
    });
    it('Poder não mostra Maestria', () => {
        fichaMock = { poderes: [{ id: 1, genjutsu: { rank: 1, sentidos: [] } }] };
        render(<GenjutsuEditor itemId={1} />);
        expect(screen.queryByLabelText('Maestria do Genjutsu')).toBeNull();
    });
});
