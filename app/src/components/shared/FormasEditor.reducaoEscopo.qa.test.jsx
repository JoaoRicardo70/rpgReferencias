import React from 'react';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import FormasEditor from './FormasEditor';

// QA - Formas Misticas: efeito de reducao com escopo (ativo e passivo) gravado na Config da Forma.

afterEach(() => cleanup());
beforeEach(() => { vi.spyOn(window, 'alert').mockImplementation(() => {}); });

const forma = () => ({ id: 'f1', nome: 'Gelida', acumulaFormaBase: true, configs: [{ id: 'c1', nome: 'Padrão', efeitos: [], efeitosPassivos: [] }] });
const montar = () => {
    const onSalvarForma = vi.fn();
    render(<FormasEditor formas={[forma()]} onSalvarForma={onSalvarForma} onAtivarForma={() => {}} onDeletarForma={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: /FORMAS MÍSTICAS/ }));
    fireEvent.click(screen.getByRole('button', { name: 'EDITAR' }));
    return onSalvarForma;
};
const salvar = () => fireEvent.click(screen.getByRole('button', { name: /SALVAR|FORJAR FORMA|GRAVAR/i }));
const selAtributo = (i) => screen.getAllByRole('combobox').filter(s => [...s.options].some(o => o.value === 'reducao_dano'))[i];
const nomeInput = (ph) => screen.getByPlaceholderText(ph);
const botoesAdd = () => screen.getAllByRole('button', { name: /^\+$/ });

describe('FormasEditor - escopo da reducao', () => {
    it('o seletor "Contra" so aparece quando o atributo e de reducao', () => {
        montar();
        expect(screen.queryByLabelText('Contra qual dano a redução vale')).toBeNull();
        fireEvent.change(selAtributo(0), { target: { value: 'reducao_dano' } });
        expect(screen.getAllByLabelText('Contra qual dano a redução vale')).toHaveLength(1);
        fireEvent.change(selAtributo(1), { target: { value: 'reducao_dano_fixa' } });
        expect(screen.getAllByLabelText('Contra qual dano a redução vale')).toHaveLength(2);
    });
    it('efeito ativo grava o escopo na Config', () => {
        const onSalvar = montar();
        fireEvent.change(selAtributo(0), { target: { value: 'reducao_dano' } });
        fireEvent.change(nomeInput('Nome (Ex: Vento)'), { target: { value: 'Manto' } });
        fireEvent.change(screen.getAllByPlaceholderText('Val')[0], { target: { value: '100' } });
        fireEvent.change(screen.getByLabelText('Contra qual dano a redução vale'), { target: { value: 'cat:elementos-avancados' } });
        fireEvent.click(botoesAdd()[0]);
        expect(screen.getByText(/contra Elementos Avançados/)).toBeTruthy();
        salvar();
        const gravada = onSalvar.mock.calls[0][0];
        expect(gravada.configs[0].efeitos[0]).toMatchObject({ nome: 'Manto', atributo: 'reducao_dano', valor: '100', escopo: 'cat:elementos-avancados' });
    });
    it('efeito passivo grava o escopo na Config', () => {
        const onSalvar = montar();
        fireEvent.change(selAtributo(1), { target: { value: 'reducao_dano_fixa' } });
        fireEvent.change(nomeInput('Nome (Ex: Aura)'), { target: { value: 'Placa' } });
        fireEvent.change(screen.getAllByPlaceholderText('Val')[1], { target: { value: '7' } });
        fireEvent.change(screen.getByLabelText('Contra qual dano a redução vale'), { target: { value: 'fogo' } });
        fireEvent.click(botoesAdd()[1]);
        salvar();
        expect(onSalvar.mock.calls[0][0].configs[0].efeitosPassivos[0]).toMatchObject({ atributo: 'reducao_dano_fixa', valor: '7', escopo: 'fogo' });
    });
    it('sem escolher alvo, nao grava a chave escopo', () => {
        const onSalvar = montar();
        fireEvent.change(selAtributo(0), { target: { value: 'reducao_dano' } });
        fireEvent.change(nomeInput('Nome (Ex: Vento)'), { target: { value: 'Pele' } });
        fireEvent.change(screen.getAllByPlaceholderText('Val')[0], { target: { value: '20' } });
        fireEvent.click(botoesAdd()[0]);
        salvar();
        expect('escopo' in onSalvar.mock.calls[0][0].configs[0].efeitos[0]).toBe(false);
    });
    it('os campos temporarios do rascunho (tEscA/tEscP) nao vazam para a Forma salva', () => {
        const onSalvar = montar();
        fireEvent.change(selAtributo(0), { target: { value: 'reducao_dano' } });
        fireEvent.change(screen.getByLabelText('Contra qual dano a redução vale'), { target: { value: 'fogo' } });
        salvar();
        const cfg = onSalvar.mock.calls[0][0].configs[0];
        expect(Object.keys(cfg).filter(k => /^t[A-Z]/.test(k))).toEqual([]);
    });
});
