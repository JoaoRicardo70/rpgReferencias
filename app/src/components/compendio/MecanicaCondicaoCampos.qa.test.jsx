import React, { useState } from 'react';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import MecanicaCondicaoCampos from './MecanicaCondicaoCampos';
import { CompendioFormProvider } from './CompendioFormContext';
import { CompendioCondicoes } from './CompendioSubComponents';
import useStore from '../../stores/useStore';
import { registrarEstadosDaMesa } from '../../core/condicoes';
import { salvarFichaSilencioso } from '../../services/firebase-sync';

vi.mock('../../services/firebase-sync', () => ({
    salvarFichaSilencioso: vi.fn(),
    salvarFirebaseImediato: vi.fn(() => Promise.resolve()),
    enviarParaFeed: vi.fn(),
    uploadImagem: vi.fn(),
}));

afterEach(() => { cleanup(); registrarEstadosDaMesa({}); });

describe('MecanicaCondicaoCampos (isolado)', () => {
    const montar = (inicial) => {
        const onChange = vi.fn();
        const Pai = () => { const [m, setM] = useState(inicial); return <MecanicaCondicaoCampos mecanica={m} onChange={(n) => { onChange(n); setM(n); }} />; };
        render(<Pai />);
        return onChange;
    };

    it('mecanica vazia ou indefinida: mostra todos os campos e o aviso de marcador', () => {
        montar(undefined);
        ['💥 Dano extra ao ser atingido', '🩸 Dano no começo do turno', 'Desvantagens em ataques', 'Desvantagens em testes', 'Vantagens de quem ataca', 'Evasiva -%', 'Resistência -%', 'Deslocamento -%', 'Cura recebida -%', 'Conta como'].forEach(r => expect(screen.getByLabelText(r)).toBeTruthy());
        expect(screen.getByText(/ela é só um marcador/)).toBeTruthy();
        expect(screen.getByLabelText('Conta como').value).toBe('');
        expect(screen.getByText(/perde o turno/)).toBeTruthy();
        expect(screen.getByText(/perde 1 carga ao sofrer dano/)).toBeTruthy();
    });
    it('mecanica null tambem nao quebra', () => {
        expect(() => montar(null)).not.toThrow();
    });
    it('preenche os campos com o valor recebido e esconde o aviso de marcador', () => {
        montar({ danoAtingido: '2d6', desvAtaque: 2, evasiva: 30, contaComo: 'lento', perdeTurno: true });
        expect(screen.getByLabelText('💥 Dano extra ao ser atingido').value).toBe('2d6');
        expect(screen.getByLabelText('Desvantagens em ataques').value).toBe('2');
        expect(screen.getByLabelText('Evasiva -%').value).toBe('30');
        expect(screen.getByLabelText('Conta como').value).toBe('lento');
        expect(screen.queryByText(/ela é só um marcador/)).toBeNull();
    });
    it('digitar chama onChange com a mecanica completa (mescla com o que ja tinha)', () => {
        const onChange = montar({ desvAtaque: 1 });
        fireEvent.change(screen.getByLabelText('🩸 Dano no começo do turno'), { target: { value: '1d4' } });
        expect(onChange).toHaveBeenLastCalledWith({ desvAtaque: 1, danoTurno: '1d4' });
        fireEvent.change(screen.getByLabelText('Cura recebida -%'), { target: { value: '25' } });
        expect(onChange).toHaveBeenLastCalledWith({ desvAtaque: 1, danoTurno: '1d4', cura: '25' });
    });
    it('dado invalido marca aria-invalid; valido nao', () => {
        montar({});
        const campo = screen.getByLabelText('💥 Dano extra ao ser atingido');
        expect(campo.getAttribute('aria-invalid')).toBe('false');
        fireEvent.change(campo, { target: { value: 'abc' } });
        expect(campo.getAttribute('aria-invalid')).toBe('true');
        fireEvent.change(campo, { target: { value: '2d6' } });
        expect(campo.getAttribute('aria-invalid')).toBe('false');
    });
    it('"Conta como" lista as 4 opcoes mais "nenhum"', () => {
        montar({});
        const valores = [...screen.getByLabelText('Conta como').querySelectorAll('option')].map(o => o.value);
        expect(valores).toEqual(['', 'lento', 'imobilizado', 'incapacitado', 'vulneravel']);
    });
    it('checkboxes enviam booleanos', () => {
        const onChange = montar({});
        fireEvent.click(screen.getByLabelText(/perde o turno/));
        expect(onChange).toHaveBeenLastCalledWith({ perdeTurno: true });
        fireEvent.click(screen.getByLabelText(/perde 1 carga ao sofrer dano/));
        expect(onChange).toHaveBeenLastCalledWith({ perdeTurno: true, perdeCargaComDano: true });
    });
    it('campos numericos trazem os limites no atributo max', () => {
        montar({});
        expect(screen.getByLabelText('Desvantagens em ataques').getAttribute('max')).toBe('3');
        expect(screen.getByLabelText('Vantagens de quem ataca').getAttribute('max')).toBe('2');
        expect(screen.getByLabelText('Evasiva -%').getAttribute('max')).toBe('100');
    });
});

describe('Compendio: editor de condicoes', () => {
    let minhaFicha;
    const montarCompendio = (overrides = {}) => {
        minhaFicha = { bio: {}, compendioOverrides: { condicoes: overrides } };
        useStore.setState({ minhaFicha, isMestre: true, meuNome: 'Mestre', personagens: { Mestre: minhaFicha } });
        render(<CompendioFormProvider><CompendioCondicoes /></CompendioFormProvider>);
    };
    const salvo = () => Object.values(useStore.getState().minhaFicha.compendioOverrides.condicoes || {});
    const salvar = () => fireEvent.click(screen.getByText(/Salvar Alterações/));

    beforeEach(() => { vi.clearAllMocks(); });

    it('criar condicao (id cond_) mostra os campos da mecanica', () => {
        montarCompendio();
        fireEvent.click(screen.getByText('+ CRIAR CONDIÇÃO'));
        expect(screen.getByLabelText('💥 Dano extra ao ser atingido')).toBeTruthy();
        expect(screen.getByText(/O que ela faz/)).toBeTruthy();
    });
    it('editar condicao do sistema (id base) NAO mostra os campos', () => {
        montarCompendio();
        fireEvent.click(screen.getAllByText('✏️')[0]);
        expect(screen.getByText(/Forjando/)).toBeTruthy();
        expect(screen.queryByLabelText('💥 Dano extra ao ser atingido')).toBeNull();
        expect(screen.queryByText(/O que ela faz/)).toBeNull();
    });
    it('editar condicao com id custom_ mostra os campos', () => {
        montarCompendio({ custom_9: { id: 'custom_9', nome: 'Minha', icone: '❔', cor: '#ffffff', desc: 'x' } });
        const cartao = screen.getByText('Minha').closest('.def-box');
        fireEvent.click(within(cartao).getByText('✏️'));
        expect(screen.getByLabelText('💥 Dano extra ao ser atingido')).toBeTruthy();
    });
    it('salvar sem preencher nada: nao grava o campo `mecanica`', () => {
        montarCompendio();
        fireEvent.click(screen.getByText('+ CRIAR CONDIÇÃO'));
        salvar();
        const s = salvo();
        expect(s).toHaveLength(1);
        expect(s[0].id).toMatch(/^cond_/);
        expect('mecanica' in s[0]).toBe(false);
        expect(salvarFichaSilencioso).toHaveBeenCalled();
    });
    it('salvar normaliza: fica so o que e valido, com limites', () => {
        montarCompendio();
        fireEvent.click(screen.getByText('+ CRIAR CONDIÇÃO'));
        fireEvent.change(screen.getByLabelText('💥 Dano extra ao ser atingido'), { target: { value: '2d6' } });
        fireEvent.change(screen.getByLabelText('🩸 Dano no começo do turno'), { target: { value: 'lixo' } });
        fireEvent.change(screen.getByLabelText('Desvantagens em ataques'), { target: { value: '9' } });
        fireEvent.change(screen.getByLabelText('Evasiva -%'), { target: { value: '500' } });
        fireEvent.change(screen.getByLabelText('Deslocamento -%'), { target: { value: '-5' } });
        fireEvent.change(screen.getByLabelText('Conta como'), { target: { value: 'incapacitado' } });
        fireEvent.click(screen.getByLabelText(/perde o turno/));
        salvar();
        expect(salvo()[0].mecanica).toEqual({ danoAtingido: '2d6', desvAtaque: 3, evasiva: 100, contaComo: 'incapacitado', perdeTurno: true });
    });
    it('mecanica apagada na edicao some do salvo', () => {
        montarCompendio({ cond_5: { id: 'cond_5', nome: 'Velha', icone: '❔', cor: '#ffffff', desc: 'x', mecanica: { desvAtaque: 2 } } });
        const cartao = screen.getByText('Velha').closest('.def-box');
        fireEvent.click(within(cartao).getByText('✏️'));
        expect(screen.getByLabelText('Desvantagens em ataques').value).toBe('2');
        fireEvent.change(screen.getByLabelText('Desvantagens em ataques'), { target: { value: '' } });
        salvar();
        expect('mecanica' in useStore.getState().minhaFicha.compendioOverrides.condicoes.cond_5).toBe(false);
    });
    it('mecanica gravada por fora com lixo e limpa ao salvar', () => {
        montarCompendio({ cond_6: { id: 'cond_6', nome: 'Suja', icone: '❔', cor: '#ffffff', desc: 'x', mecanica: { desvAtaque: 77, hack: true, danoTurno: 'xx' } } });
        const cartao = screen.getByText('Suja').closest('.def-box');
        fireEvent.click(within(cartao).getByText('✏️'));
        salvar();
        expect(useStore.getState().minhaFicha.compendioOverrides.condicoes.cond_6.mecanica).toEqual({ desvAtaque: 3 });
    });
    it('cartao da condicao mostra o resumo da mecanica so quando ha mecanica', () => {
        registrarEstadosDaMesa({ cond_7: { nome: 'Veneno', mecanica: { danoTurno: '1d6' } } });
        montarCompendio({
            cond_7: { id: 'cond_7', nome: 'Veneno', icone: '☠️', cor: '#00ff00', desc: 'x', mecanica: { danoTurno: '1d6' } },
            cond_8: { id: 'cond_8', nome: 'Marcador', icone: '❔', cor: '#ffffff', desc: 'x' },
        });
        const c7 = screen.getByText('Veneno').closest('.def-box');
        expect(within(c7).getByText(/Com 1 carga/)).toBeTruthy();
        const c8 = screen.getByText('Marcador').closest('.def-box');
        expect(within(c8).queryByText(/Com 1 carga/)).toBeNull();
    });
    it('cancelar nao grava nada', () => {
        montarCompendio();
        fireEvent.click(screen.getByText('+ CRIAR CONDIÇÃO'));
        fireEvent.change(screen.getByLabelText('Desvantagens em ataques'), { target: { value: '2' } });
        fireEvent.click(screen.getByText('Cancelar'));
        expect(salvo()).toHaveLength(0);
        expect(screen.queryByLabelText('Desvantagens em ataques')).toBeNull();
    });
});
