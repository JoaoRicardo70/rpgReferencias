import React, { useState } from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import ValorDoEfeito from './ValorDoEfeito';

let alerta;
beforeEach(() => { alerta = vi.spyOn(window, 'alert').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const ef = (nome, valor) => ({ nome, atributo: 'forca', propriedade: 'base', valor });
const campo = (nome = 'Aura') => screen.getByLabelText(`Valor de ${nome}`);
const digitar = (el, v) => { el.focus(); fireEvent.change(el, { target: { value: v } }); };
function montar(efeito = ef('Aura', '10'), retorno) {
    const onChange = vi.fn(() => retorno);
    render(<ValorDoEfeito efeito={efeito} onChange={onChange} />);
    return onChange;
}

describe('ValorDoEfeito', () => {
    it('blur confirma', () => {
        const on = montar();
        digitar(campo(), '2,5');
        fireEvent.blur(campo());
        expect(on).toHaveBeenCalledTimes(1);
        expect(on.mock.calls[0][0]).toEqual(ef('Aura', '2.5'));
    });
    it('Enter confirma uma vez so', () => {
        const on = montar();
        digitar(campo(), '15');
        fireEvent.keyDown(campo(), { key: 'Enter' });
        expect(on).toHaveBeenCalledTimes(1);
        expect(on.mock.calls[0][0].valor).toBe('15');
    });
    it('Esc desfaz sem chamar onChange nem deixar o Esc subir; a edicao seguinte funciona', () => {
        const fora = vi.fn();
        const on = vi.fn();
        render(<div onKeyDown={fora}><ValorDoEfeito efeito={ef('Aura', '10')} onChange={on} /></div>);
        digitar(campo(), '99');
        fireEvent.keyDown(campo(), { key: 'Escape' });
        expect(campo().value).toBe('10');
        expect(on).not.toHaveBeenCalled();
        expect(fora).not.toHaveBeenCalled();
        digitar(campo(), '11');
        fireEvent.blur(campo());
        expect(on).toHaveBeenCalledTimes(1);
    });
    it.each(['', 'abc'])('invalido %j volta ao valor anterior com alert', (v) => {
        const on = montar();
        digitar(campo(), v);
        fireEvent.blur(campo());
        expect(on).not.toHaveBeenCalled();
        expect(campo().value).toBe('10');
        expect(alerta).toHaveBeenCalledTimes(1);
    });
    it('sem mudanca (so espacos) nao chama nada', () => {
        const on = montar();
        digitar(campo(), ' 10 ');
        fireEvent.blur(campo());
        expect(on).not.toHaveBeenCalled();
        expect(alerta).not.toHaveBeenCalled();
        expect(campo().value).toBe('10');
    });
    it('onChange false recusa e o campo volta', () => {
        montar(ef('Aura', '10'), false);
        digitar(campo(), '20');
        fireEvent.blur(campo());
        expect(campo().value).toBe('10');
    });
    it('remover a linha de cima nao troca os valores (chave por indice)', () => {
        function Lista() {
            const [l, setL] = useState([ef('A', '1'), ef('B', '2'), ef('C', '3')]);
            return l.map((e, i) => (
                <div key={i}>
                    <ValorDoEfeito efeito={e} onChange={n => setL(l.map((x, j) => (j === i ? n : x)))} />
                    <button onClick={() => setL(l.filter((_, j) => j !== i))}>del {e.nome}</button>
                </div>
            ));
        }
        render(<Lista />);
        digitar(campo('B'), '22');
        fireEvent.blur(campo('B'));
        fireEvent.click(screen.getByText('del A'));
        expect(campo('B').value).toBe('22');
        expect(campo('C').value).toBe('3');
        expect(screen.queryByLabelText('Valor de A')).toBeNull();
    });
});
