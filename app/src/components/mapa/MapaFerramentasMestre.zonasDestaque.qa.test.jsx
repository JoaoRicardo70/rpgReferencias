import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';

const ctxMock = { valor: null };
vi.mock('./MapaFormContext', () => ({ useMapaForm: () => ctxMock.valor }));
vi.mock('../../stores/useStore', () => ({ default: vi.fn(() => null) }));
vi.mock('../../services/firebase-sync', () => ({}));

import { MapaMestreGerenciadorZonas } from './MapaFerramentasMestre';
import { EVENTO_DESTAQUE_DA_ZONA } from '../../core/zonas3D';

afterEach(() => { cleanup(); });

const zonas = [{ id: 'z1', nome: 'Névoa', raio: 2, duracao: 3, rgb: '0,255,0' }, { id: 'z2', nome: 'Fogo', raio: 1, duracao: 1, rgb: '255,0,0' }];
const montar = () => {
    ctxMock.valor = { isMestre: true, isModoRP: false, mestreVendoRP: false, cenario: { zonas }, deletarZona: vi.fn() };
    const fn = vi.fn();
    window.addEventListener(EVENTO_DESTAQUE_DA_ZONA, fn);
    render(<MapaMestreGerenciadorZonas />);
    return { fn, limpar: () => window.removeEventListener(EVENTO_DESTAQUE_DA_ZONA, fn) };
};
const ids = (fn) => fn.mock.calls.map(c => c[0].detail.id);

describe('MapaMestreGerenciadorZonas - destaque no 3D', () => {
    it('passar o mouse no chip dispara o id; sair dispara null', () => {
        const { fn, limpar } = montar();
        const chip = screen.getByText(/Névoa \(Raio/).parentElement;
        fireEvent.mouseEnter(chip);
        fireEvent.mouseLeave(chip);
        fireEvent.mouseEnter(screen.getByText(/Fogo \(Raio/).parentElement);
        limpar();
        expect(ids(fn)).toEqual(['z1', null, 'z2']);
    });
    it('foco e blur também destacam', () => {
        const { fn, limpar } = montar();
        const chip = screen.getByText(/Névoa \(Raio/).parentElement;
        fireEvent.focus(chip); fireEvent.blur(chip);
        limpar();
        expect(ids(fn)).toEqual(['z1', null]);
    });
});
