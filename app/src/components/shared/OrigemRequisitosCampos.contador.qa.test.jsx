import React, { useState } from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import OrigemRequisitosCampos from './OrigemRequisitosCampos';
import useStore from '../../stores/useStore';

vi.mock('../../stores/useStore', () => ({ default: vi.fn() }));
vi.mock('../../services/firebase-sync', () => ({ salvarCaminhosDoCenario: vi.fn() }));
useStore.mockImplementation((sel) => sel({ cenario: {}, isMestre: false }));

let atual;
const ficha = { contadores: [{ id: 'c1', nome: 'Cargas', valor: 1 }], poderes: [], ataquesElementais: [], inventario: [] };
function Tela({ f = ficha }) {
    const [reqs, setReqs] = useState([]);
    const [origem, setOrigem] = useState(null);
    atual = reqs;
    return <OrigemRequisitosCampos ficha={f} origem={origem} setOrigem={setOrigem} requisitos={reqs} setRequisitos={setReqs} />;
}
afterEach(() => cleanup());

const escolher = (r, minimo) => {
    fireEvent.change(r.getByLabelText('Tipo de requisito'), { target: { value: 'contador' } });
    fireEvent.change(r.getByLabelText('Qual'), { target: { value: 'c1' } });
    if (minimo !== undefined) fireEvent.change(r.getByLabelText('Valor mínimo do contador'), { target: { value: minimo } });
};
const botao = (r) => r.getByText('+ Adicionar requisito');

describe('requisito de contador na tela', () => {
    it('adiciona com o mínimo, descreve, e volta o mínimo para 1', () => {
        const r = render(<Tela />);
        escolher(r, '3');
        fireEvent.click(botao(r));
        expect(atual).toEqual([{ tipo: 'contador', id: 'c1', minimo: '3' }]);
        expect(r.container.textContent).toContain('Cargas em 3 ou mais (agora 1)');
        expect(r.getByLabelText('Valor mínimo do contador').value).toBe('1');
    });
    it('mínimo vazio vale 1', () => {
        const r = render(<Tela />);
        escolher(r, '');
        fireEvent.click(botao(r));
        expect(r.container.textContent).toContain('Cargas em 1 ou mais');
    });
    it('mesmo contador de novo é recusado', () => {
        const r = render(<Tela />);
        escolher(r, '2');
        fireEvent.click(botao(r));
        escolher(r, '5');
        expect(botao(r).disabled).toBe(true);
        expect(r.container.textContent).toContain('já está na lista');
    });
    it('sem contadores avisa e não deixa adicionar', () => {
        const r = render(<Tela f={{}} />);
        fireEvent.change(r.getByLabelText('Tipo de requisito'), { target: { value: 'contador' } });
        expect(r.container.textContent).toContain('Nada para escolher na ficha');
        expect(botao(r).disabled).toBe(true);
    });
});
