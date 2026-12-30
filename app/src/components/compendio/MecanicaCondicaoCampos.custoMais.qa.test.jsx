import React, { useState } from 'react';
import { render, cleanup, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, afterEach } from 'vitest';
import MecanicaCondicaoCampos from './MecanicaCondicaoCampos';
import { normalizarMecanica } from '../../core/estadosDaMesa';

// QA - campos "Gastar energia custa +%".
let ultima;
function Host({ inicial = {} }) {
    const [m, setM] = useState(inicial);
    ultima = m;
    return <MecanicaCondicaoCampos mecanica={m} onChange={setM} />;
}
afterEach(() => cleanup());
const pct = () => screen.getByLabelText('Gastar energia custa +%');
const energia = () => screen.getByLabelText('Energia que fica mais cara');

describe('campos custoMais', () => {
    it('grava porcentagem e energia', () => {
        render(<Host />);
        fireEvent.change(pct(), { target: { value: '40' } });
        fireEvent.change(energia(), { target: { value: 'mana' } });
        expect(normalizarMecanica(ultima)).toEqual({ custoMais: 40, custoMaisEnergia: 'mana' });
        expect(screen.queryByText(/ela é só um marcador/)).toBeNull();
    });
    it('reabre o gravado, volta para qualquer energia e apagar limpa', () => {
        render(<Host inicial={{ custoMais: 25, custoMaisEnergia: 'aura' }} />);
        expect(pct().value).toBe('25');
        expect(energia().value).toBe('aura');
        fireEvent.change(energia(), { target: { value: '' } });
        expect(normalizarMecanica(ultima)).toEqual({ custoMais: 25 });
        fireEvent.change(pct(), { target: { value: '' } });
        expect(normalizarMecanica(ultima)).toEqual({});
        expect(pct().getAttribute('max')).toBe('500');
    });
});
