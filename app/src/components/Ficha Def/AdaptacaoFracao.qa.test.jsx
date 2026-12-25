import React, { useState } from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { produce } from 'immer';
import AdaptacaoFracao from './AdaptacaoFracao';

afterEach(cleanup);

const api = {};
function Palco({ inicial, salvar }) {
    const [ficha, setFicha] = useState(inicial);
    api.ficha = ficha; api.trocar = setFicha;
    return <AdaptacaoFracao ficha={ficha} salvar={salvar} updateFicha={(cb) => setFicha((f) => produce(f, (d) => { cb(d); }))} />;
}
const montar = (categoria = 'infinity', combate = { adaptacaoFracao: 50 }) => {
    const salvar = vi.fn();
    render(<Palco salvar={salvar} inicial={{ poderes: [{ id: 'p1', nome: 'Poder A', categoria }], combate: { adaptacaoOrigem: { tipo: 'poder', id: 'p1', nome: 'Poder A' }, ...combate } }} />);
    return salvar;
};
const campo = () => screen.getByLabelText('Fração da diferença (%)');
const digitar = (v) => fireEvent.change(campo(), { target: { value: v } });
const sair = () => fireEvent.blur(campo());
const c = () => api.ficha.combate;
const botao = () => screen.getByRole('button');

describe('AdaptacaoFracao', () => {
    it('automática mostra a fração da categoria e o botão Fixar', () => {
        montar();
        expect(campo().value).toBe('65');
        expect(screen.getByRole('status').textContent).toContain('Automática pela origem (Infinity)');
        expect(botao().textContent).toContain('Fixar à mão');
    });
    it('não grava enquanto digita, só ao sair', () => {
        const salvar = montar();
        digitar('7'); digitar('70');
        expect(salvar).not.toHaveBeenCalled();
        expect(c().adaptacaoFracao).toBe(50);
        sair();
        expect(c()).toMatchObject({ adaptacaoFracao: 70, adaptacaoFracaoManual: true });
        expect(salvar).toHaveBeenCalledTimes(1);
    });
    it('Enter grava uma única vez; outra tecla não', () => {
        const salvar = montar();
        const el = campo(); el.focus();
        digitar('30');
        fireEvent.keyDown(el, { key: 'a' });
        expect(salvar).not.toHaveBeenCalled();
        act(() => { fireEvent.keyDown(el, { key: 'Enter' }); });
        expect(c().adaptacaoFracao).toBe(30);
        expect(salvar).toHaveBeenCalledTimes(1);
    });
    it('sair sem mudar não grava nem fixa', () => {
        const salvar = montar();
        sair(); digitar('65'); sair();
        expect(salvar).not.toHaveBeenCalled();
        expect(c().adaptacaoFracaoManual).toBeUndefined();
    });
    it('vazio volta à automática quando era manual', () => {
        const salvar = montar('infinity', { adaptacaoFracao: 20, adaptacaoFracaoManual: true });
        digitar(''); sair();
        expect(c().adaptacaoFracaoManual).toBeUndefined();
        expect(campo().value).toBe('65');
        expect(salvar).toHaveBeenCalledTimes(1);
    });
    it('vazio já na automática repõe o número sem salvar', () => {
        const salvar = montar();
        digitar(''); sair();
        expect(campo().value).toBe('65');
        expect(salvar).not.toHaveBeenCalled();
    });
    it('número pela metade (badInput) não volta à automática', () => {
        const salvar = montar('infinity', { adaptacaoFracao: 20 });
        const el = campo();
        digitar('');
        Object.defineProperty(el, 'validity', { value: { badInput: true }, configurable: true });
        fireEvent.blur(el);
        expect(el.value).toBe('20');
        expect(salvar).not.toHaveBeenCalled();
    });
    it('0 é gravado e aparece como 0', () => {
        montar();
        digitar('0'); sair();
        expect(c()).toMatchObject({ adaptacaoFracao: 0, adaptacaoFracaoManual: true });
        expect(campo().value).toBe('0');
    });
    it.each([['250', 100], ['-10', 0]])('%s é limitado a %i', (v, esperado) => {
        montar();
        digitar(v); sair();
        expect(c().adaptacaoFracao).toBe(esperado);
        expect(campo().value).toBe(String(esperado));
    });
    it('acima de 100 já estando em 100 corrige o campo sem salvar', () => {
        const salvar = montar('poder', { adaptacaoFracao: 100 });
        digitar('500'); sair();
        expect(campo().value).toBe('100');
        expect(salvar).not.toHaveBeenCalled();
    });
    it('Fixar grava o valor atual como manual; Voltar apaga', () => {
        const salvar = montar('singularidade');
        fireEvent.click(botao());
        expect(c()).toMatchObject({ adaptacaoFracao: 80, adaptacaoFracaoManual: true });
        expect(botao().textContent).toContain('Voltar à automática (80%)');
        fireEvent.click(botao());
        expect(c().adaptacaoFracaoManual).toBeUndefined();
        expect(salvar).toHaveBeenCalledTimes(2);
    });
    it('mudança externa da categoria atualiza o campo', () => {
        montar('poder');
        expect(campo().value).toBe('50');
        act(() => api.trocar((f) => produce(f, (d) => { d.poderes[0].categoria = 'singularidade'; })));
        expect(campo().value).toBe('80');
    });

    // Ordem real do navegador ao clicar num botão com o campo em foco: mousedown, blur do campo, click no mesmo nó. (sem o blur se o mousedown for cancelado)
    const clicarSaindoDoCampo = () => {
        const b = botao();
        if (fireEvent.mouseDown(b)) fireEvent.blur(campo());
        fireEvent.click(b);
    };
    it('digitar e clicar direto em "Fixar" mantém o valor digitado', () => {
        montar();
        digitar('70');
        clicarSaindoDoCampo();
        expect(c()).toMatchObject({ adaptacaoFracao: 70, adaptacaoFracaoManual: true });
    });
    it('apagar o campo e clicar direto em "Voltar à automática" fica automática', () => {
        montar('infinity', { adaptacaoFracao: 20, adaptacaoFracaoManual: true });
        digitar('');
        clicarSaindoDoCampo();
        expect(c().adaptacaoFracaoManual).toBeUndefined();
    });
});
