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
const rank = () => screen.getByLabelText('Rank do Genjutsu');
const chip = (n) => screen.getByRole('button', { name: new RegExp(n) });

describe('GenjutsuEditor', () => {
    it('marcar grava genjutsu padrao e salva; desmarcar apaga', () => {
        fichaMock = { poderes: [{ id: 7, nome: 'X' }] };
        const { rerender } = render(<GenjutsuEditor itemId="7" />);
        const liga = screen.getByRole('checkbox', { name: /Genjutsu/ });
        expect(liga.checked).toBe(false);
        fireEvent.click(liga);
        expect(fichaMock.poderes[0].genjutsu).toEqual({ rank: 1, sentidos: ['visao', 'audicao'] });
        expect(callSave).toHaveBeenCalledTimes(1);
        rerender(<GenjutsuEditor itemId="7" />);
        fireEvent.click(screen.getByRole('checkbox', { name: /Genjutsu/ }));
        expect('genjutsu' in fichaMock.poderes[0]).toBe(false);
        expect(callSave).toHaveBeenCalledTimes(2);
    });
    it('altera rank', () => {
        fichaMock = { poderes: [{ id: 7, genjutsu: { rank: 2, sentidos: ['tato'] } }] };
        render(<GenjutsuEditor itemId={7} />);
        fireEvent.change(rank(), { target: { value: '9' } });
        expect(fichaMock.poderes[0].genjutsu).toEqual({ rank: 9, sentidos: ['tato'] });
    });
    it.each([['1', 1], ['10', 10]])('rank extremo %s do select grava %s (limites 1 e 10)', (v, esperado) => {
        fichaMock = { poderes: [{ id: 7, genjutsu: { rank: 2, sentidos: [] } }] };
        render(<GenjutsuEditor itemId={7} />);
        fireEvent.change(rank(), { target: { value: v } });
        const r = fichaMock.poderes[0].genjutsu.rank;
        expect(r).toBeGreaterThanOrEqual(1); expect(r).toBeLessThanOrEqual(10);
        expect(r).toBe(esperado);
    });
    it('opcoes do select vao de 1 a 10; rank invalido salvo e exibido dentro do intervalo', () => {
        fichaMock = { poderes: [{ id: 7, genjutsu: { rank: 500, sentidos: [] } }] };
        render(<GenjutsuEditor itemId={7} />);
        expect([...rank().options].map(o => o.value)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
        expect(rank().value).toBe('10');
    });
    it('liga/desliga sentidos, mantem ordem oficial, ignora duplicados', () => {
        fichaMock = { poderes: [{ id: 7, genjutsu: { rank: 3, sentidos: ['audicao'] } }] };
        const { rerender } = render(<GenjutsuEditor itemId={7} />);
        fireEvent.click(chip('Visão'));
        expect(fichaMock.poderes[0].genjutsu.sentidos).toEqual(['visao', 'audicao']);
        rerender(<GenjutsuEditor itemId={7} />);
        fireEvent.click(chip('Audição'));
        expect(fichaMock.poderes[0].genjutsu.sentidos).toEqual(['visao']);
        rerender(<GenjutsuEditor itemId={7} />);
        fireEvent.click(chip('Visão'));
        expect(fichaMock.poderes[0].genjutsu).toEqual({ rank: 3, sentidos: [] });
        expect(chip('Olfato').getAttribute('aria-pressed')).toBe('false');
    });
    it('item inexistente nao renderiza; colecao habilidades funciona', () => {
        fichaMock = { poderes: [] };
        expect(render(<GenjutsuEditor itemId="9" />).container.innerHTML).toBe('');
        cleanup();
        fichaMock = { habilidades: [{ id: 'h', nome: 'H' }] };
        render(<GenjutsuEditor colecao="habilidades" itemId="h" />);
        fireEvent.click(screen.getByRole('checkbox', { name: /Genjutsu/ }));
        expect(fichaMock.habilidades[0].genjutsu.rank).toBe(1);
    });
    it('ficha sem a colecao nao quebra', () => {
        fichaMock = {};
        expect(() => render(<GenjutsuEditor itemId="1" />)).not.toThrow();
    });
});
