import React from 'react';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import RecuperacaoNaFicha from './RecuperacaoNaFicha';
import useStore from '../../stores/useStore';
import { enviarParaFeed, salvarFichaSilencioso } from '../../services/firebase-sync';
import { getTetoExibidoComFator, FATOR_EXIBICAO_VITAIS as F } from '../../core/vitals';

vi.mock('../../services/firebase-sync', () => ({ enviarParaFeed: vi.fn(), salvarFichaSilencioso: vi.fn(), salvarFirebaseImediato: vi.fn() }));

const vital = (atual) => ({ base: 100000000, atual });
const ef = (atributo, valor) => ({ atributo, propriedade: 'base', valor });
const ficha = (efeitos, extra = {}) => ({ passivas: [{ nome: 'p', efeitos }], vida: { base: 1000000, atual: 1000 }, mana: vital(100 * F), aura: vital(100 * F), chakra: vital(0), corpo: vital(100 * F), ...extra });
const montar = (f) => { useStore.setState({ minhaFicha: f, meuNome: 'Heroi' }); return render(<RecuperacaoNaFicha />); };
const minha = () => useStore.getState().minhaFicha;
const digitar = (v) => fireEvent.change(screen.getByLabelText('Quanto converter'), { target: { value: v } });

beforeEach(() => { vi.clearAllMocks(); window.alert = vi.fn(); });
afterEach(() => cleanup());

describe('RecuperacaoNaFicha', () => {
    it('some sem os efeitos e com ficha vazia', () => {
        expect(montar(ficha([])).container.innerHTML).toBe('');
        cleanup();
        expect(montar({}).container.innerHTML).toBe('');
    });
    it('so descanso: sem controles de conversao', () => {
        montar(ficha([ef('descanso_curto', 25)]));
        expect(screen.getByRole('button', { name: /Descanso curto \(25%\)/ })).toBeTruthy();
        expect(screen.queryByLabelText('Quanto converter')).toBeNull();
    });
    it('so conversao: sem botao de descanso', () => {
        montar(ficha([ef('converter_energia', 100)]));
        expect(screen.queryByRole('button', { name: /Descanso curto/ })).toBeNull();
        expect(screen.getByText('Chega 100% do que sai.')).toBeTruthy();
    });
    it('descanso: muda a ficha, salva e anuncia no Feed', () => {
        montar(ficha([ef('descanso_curto', 25)]));
        const antes = minha().chakra.atual;
        act(() => { fireEvent.click(screen.getByRole('button', { name: /Descanso curto/ })); });
        expect(minha().chakra.atual).toBeGreaterThan(antes);
        expect(salvarFichaSilencioso).toHaveBeenCalled();
        const msg = enviarParaFeed.mock.calls[0][0];
        expect(msg).toMatchObject({ tipo: 'sistema', nome: 'SISTEMA' });
        expect(msg.texto).toContain('Heroi fez um descanso curto');
        const esperado = Math.floor((minha().chakra.atual - antes) / F).toLocaleString('pt-BR');
        expect(msg.texto).toContain(`${esperado} de Chakra`);
        expect(msg.texto).not.toMatch(/NaN|undefined/);
    });
    it('em luta: botao desligado com o motivo', () => {
        montar(ficha([ef('descanso_curto', 25)], { iniciativa: 10 }));
        expect(screen.getByRole('button', { name: /Descanso curto/ }).disabled).toBe(true);
        expect(screen.getByText('Não dá para descansar no meio da luta.')).toBeTruthy();
    });
    it('tudo cheio: nao salva nem anuncia', () => {
        const f = ficha([ef('descanso_curto', 25)]);
        ['vida', 'mana', 'aura', 'chakra', 'corpo'].forEach(k => { f[k].atual = getTetoExibidoComFator(k, f); });
        montar(f);
        act(() => { fireEvent.click(screen.getByRole('button', { name: /Descanso curto/ })); });
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('conversao: previa, aplica, limpa o campo e anuncia', () => {
        montar(ficha([ef('converter_energia', 50)]));
        digitar('40');
        expect(screen.getByText('Saem 40 e entram 20.')).toBeTruthy();
        act(() => { fireEvent.click(screen.getByRole('button', { name: 'Converter' })); });
        expect(minha().mana.atual).toBe(60 * F);
        expect(minha().chakra.atual).toBe(20 * F);
        expect(screen.getByLabelText('Quanto converter').value).toBe('');
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(enviarParaFeed.mock.calls[0][0].texto).toBe('🔄 Heroi converteu 40 de Mana em 20 de Chakra.');
    });
    it('mesma energia: previa de erro, alerta e nada muda', () => {
        montar(ficha([ef('converter_energia', 100)]));
        fireEvent.change(screen.getByLabelText('Energia que entra'), { target: { value: 'mana' } });
        digitar('10');
        expect(screen.getByText('Escolha duas energias diferentes.')).toBeTruthy();
        act(() => { fireEvent.click(screen.getByRole('button', { name: 'Converter' })); });
        expect(window.alert).toHaveBeenCalledWith('Escolha duas energias diferentes.');
        expect(minha().mana.atual).toBe(100 * F);
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(enviarParaFeed).not.toHaveBeenCalled();
    });
    it('campo vazio: alerta "Digite"', () => {
        montar(ficha([ef('converter_energia', 100)]));
        act(() => { fireEvent.click(screen.getByRole('button', { name: 'Converter' })); });
        expect(window.alert).toHaveBeenCalledWith('Digite quanto converter.');
    });
});
