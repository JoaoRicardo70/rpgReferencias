import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import SeBloqueadoEditor from './SeBloqueadoEditor';
import useStore from '../../stores/useStore';
import { salvarFichaSilencioso } from '../../services/firebase-sync';

vi.mock('../../services/firebase-sync', async (importOriginal) => ({
    ...(await importOriginal()),
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));

const base = useStore.getState();
beforeEach(() => { vi.clearAllMocks(); useStore.setState(base, true); });
afterEach(() => cleanup());
const preparar = (seBloqueado) => useStore.setState({ meuNome: 'Heroi', minhaFicha: { ...base.minhaFicha, poderes: [{ id: 7, nome: 'Onda', ...(seBloqueado !== undefined ? { seBloqueado } : {}) }] } });
const poder = () => useStore.getState().minhaFicha.poderes[0];
const campo = () => document.querySelector('input');
const select = () => screen.queryByRole('combobox');
const digitar = (v) => { fireEvent.change(campo(), { target: { value: v } }); fireEvent.blur(campo()); };

describe('SeBloqueadoEditor', () => {
    it('salva com efeitos reduzidos por padrao', () => {
        preparar(); render(<SeBloqueadoEditor colecao="poderes" itemId={7} />);
        digitar('50');
        expect(poder().seBloqueado).toEqual({ dano: 50, efeitos: 'reduzidos' });
        expect(salvarFichaSilencioso).toHaveBeenCalled();
    });
    it('troca os efeitos', () => {
        preparar({ dano: 50, efeitos: 'reduzidos' }); render(<SeBloqueadoEditor colecao="poderes" itemId={7} />);
        expect(select()).toBeTruthy();
        fireEvent.change(select(), { target: { value: 'nenhum' } });
        expect(poder().seBloqueado).toEqual({ dano: 50, efeitos: 'nenhum' });
    });
    it('limpar apaga o campo', () => {
        preparar({ dano: 50 }); render(<SeBloqueadoEditor colecao="poderes" itemId={7} />);
        digitar('');
        expect('seBloqueado' in poder()).toBe(false);
    });
    it.each(['0', '-5'])('valor invalido %s volta ao que estava', (v) => {
        preparar({ dano: 50 }); render(<SeBloqueadoEditor colecao="poderes" itemId={7} />);
        digitar(v);
        expect(poder().seBloqueado).toEqual({ dano: 50 }); expect(campo().value).toBe('50');
    });
    it('acima de 100 vira 100', () => {
        preparar(); render(<SeBloqueadoEditor colecao="poderes" itemId={7} />);
        digitar('300');
        expect(poder().seBloqueado.dano).toBe(100);
    });
    it('item inexistente ou dado antigo invalido nao quebra', () => {
        preparar('lixo'); render(<SeBloqueadoEditor colecao="poderes" itemId={7} />);
        expect(campo().value).toBe('');
        cleanup();
        expect(() => render(<SeBloqueadoEditor colecao="poderes" itemId={999} />)).not.toThrow();
    });
});
