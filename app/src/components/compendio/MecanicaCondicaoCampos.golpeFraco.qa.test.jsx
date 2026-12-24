import React, { useState } from 'react';
import { render, cleanup, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, afterEach } from 'vitest';
import MecanicaCondicaoCampos from './MecanicaCondicaoCampos';
import { normalizarMecanica } from '../../core/estadosDaMesa';

let ultima;
function Host({ inicial = {} }) {
    const [m, setM] = useState(inicial);
    ultima = m;
    return <MecanicaCondicaoCampos mecanica={m} onChange={setM} />;
}
afterEach(() => cleanup());

describe('campos golpeFraco', () => {
    it('grava porcentagem e energia', () => {
        render(<Host />);
        fireEvent.change(screen.getByLabelText(/Poder dos golpes do portador/), { target: { value: '30' } });
        fireEvent.change(screen.getByLabelText('Energia dos golpes enfraquecidos'), { target: { value: 'mana' } });
        expect(normalizarMecanica(ultima)).toEqual({ golpeFraco: 30, golpeFracoEnergia: 'mana' });
    });
    it('reabre o que estava gravado e volta para qualquer energia', () => {
        render(<Host inicial={{ golpeFraco: 15, golpeFracoEnergia: 'aura' }} />);
        expect(screen.getByLabelText(/Poder dos golpes do portador/).value).toBe('15');
        const sel = screen.getByLabelText('Energia dos golpes enfraquecidos');
        expect(sel.value).toBe('aura');
        fireEvent.change(sel, { target: { value: '' } });
        expect(normalizarMecanica(ultima)).toEqual({ golpeFraco: 15 });
    });
});
