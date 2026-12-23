import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import DadoPorAlvoEditor from './DadoPorAlvoEditor';
import { FichaAlvoProvider } from '../Ficha Def/FichaAlvoContext';
import useStore from '../../stores/useStore';
import { salvarFichaSilencioso, salvarFichaAlvoSilencioso } from '../../services/firebase-sync';

vi.mock('../../services/firebase-sync', async (importOriginal) => ({
    ...(await importOriginal()),
    salvarFichaSilencioso: vi.fn(), salvarFichaAlvoSilencioso: vi.fn(),
    iniciarSincronizacaoFichaAlvo: vi.fn(), pararSincronizacaoFichaAlvo: vi.fn(),
}));

const base = useStore.getState();
beforeEach(() => { vi.clearAllMocks(); useStore.setState(base, true); });
afterEach(() => cleanup());
const campo = () => screen.getByRole('textbox');
const preparar = (dado, extra = {}) => useStore.setState({
    meuNome: 'Heroi',
    minhaFicha: {
        ...base.minhaFicha,
        poderes: [{ id: 7, nome: 'Onda', ...(dado !== undefined ? { dadoPorAlvo: dado } : {}), ...extra }],
        ataquesElementais: [{ id: 8, nome: 'Tec', ...(dado !== undefined ? { dadoPorAlvo: dado } : {}) }],
    },
    personagens: { Vilao: { poderes: [{ id: 7, nome: 'Outra' }] } },
});
const poder = () => useStore.getState().minhaFicha.poderes[0];
const tec = () => useStore.getState().minhaFicha.ataquesElementais[0];

describe('DadoPorAlvoEditor', () => {
    it('mostra o valor salvo como texto NdM', () => {
        preparar({ qtd: 2, faces: 6 });
        render(<DadoPorAlvoEditor colecao="poderes" itemId={7} />);
        expect(campo().value).toBe('2d6');
    });
    it('vazio quando nao ha campo', () => {
        preparar(undefined);
        render(<DadoPorAlvoEditor colecao="poderes" itemId={7} />);
        expect(campo().value).toBe('');
    });
    it('digitar e sair do campo (blur) grava objeto e salva', () => {
        preparar(undefined);
        render(<DadoPorAlvoEditor colecao="poderes" itemId={7} />);
        fireEvent.change(campo(), { target: { value: ' 3 D 8 ' } });
        fireEvent.blur(campo());
        expect(poder().dadoPorAlvo).toEqual({ qtd: 3, faces: 8 });
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
    });
    it('Enter grava', () => {
        preparar(undefined);
        render(<DadoPorAlvoEditor colecao="poderes" itemId={7} />);
        fireEvent.change(campo(), { target: { value: '2d6' } });
        fireEvent.keyDown(campo(), { key: 'Enter' });
        expect(poder().dadoPorAlvo).toEqual({ qtd: 2, faces: 6 });
    });
    it('outra tecla nao grava', () => {
        preparar(undefined);
        render(<DadoPorAlvoEditor colecao="poderes" itemId={7} />);
        fireEvent.change(campo(), { target: { value: '2d6' } });
        fireEvent.keyDown(campo(), { key: 'a' });
        expect(poder().dadoPorAlvo).toBeUndefined();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('esvaziar remove o campo', () => {
        preparar({ qtd: 2, faces: 6 });
        render(<DadoPorAlvoEditor colecao="poderes" itemId={7} />);
        fireEvent.change(campo(), { target: { value: '   ' } });
        fireEvent.blur(campo());
        expect('dadoPorAlvo' in poder()).toBe(false);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
    });
    it.each([['abc'], ['0d6'], ['2d0'], ['2d'], ['d6'], ['-2d6'], ['2d6x'], ['9999999d6']])('invalido "%s" volta ao anterior sem gravar', (v) => {
        preparar({ qtd: 2, faces: 6 });
        render(<DadoPorAlvoEditor colecao="poderes" itemId={7} />);
        fireEvent.change(campo(), { target: { value: v } });
        fireEvent.blur(campo());
        expect(campo().value).toBe('2d6');
        expect(poder().dadoPorAlvo).toEqual({ qtd: 2, faces: 6 });
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('invalido sem valor anterior volta para vazio', () => {
        preparar(undefined);
        render(<DadoPorAlvoEditor colecao="poderes" itemId={7} />);
        fireEvent.change(campo(), { target: { value: 'lixo' } });
        fireEvent.blur(campo());
        expect(campo().value).toBe('');
        expect('dadoPorAlvo' in poder()).toBe(false);
    });
    it('mesmo valor (ou so formatacao diferente) nao salva de novo', () => {
        preparar({ qtd: 2, faces: 6 });
        render(<DadoPorAlvoEditor colecao="poderes" itemId={7} />);
        fireEvent.change(campo(), { target: { value: '2D6' } });
        fireEvent.blur(campo());
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
        expect(campo().value).toBe('2d6');
    });
    it('vazio sem valor anterior nao salva', () => {
        preparar(undefined);
        render(<DadoPorAlvoEditor colecao="poderes" itemId={7} />);
        fireEvent.blur(campo());
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('em ataquesElementais grava na tecnica e nao no poder', () => {
        preparar(undefined);
        render(<DadoPorAlvoEditor colecao="ataquesElementais" itemId={8} />);
        fireEvent.change(campo(), { target: { value: '1d10' } });
        fireEvent.blur(campo());
        expect(tec().dadoPorAlvo).toEqual({ qtd: 1, faces: 10 });
        expect(poder().dadoPorAlvo).toBeUndefined();
    });
    it('aceita id numerico ou string equivalente', () => {
        preparar(undefined);
        render(<DadoPorAlvoEditor colecao="poderes" itemId="7" />);
        fireEvent.change(campo(), { target: { value: '1d4' } });
        fireEvent.blur(campo());
        expect(poder().dadoPorAlvo).toEqual({ qtd: 1, faces: 4 });
    });
    it('item inexistente nao renderiza nada', () => {
        preparar(undefined);
        const { container } = render(<DadoPorAlvoEditor colecao="poderes" itemId={999} />);
        expect(container.innerHTML).toBe('');
    });
    it('colecao inexistente nao quebra', () => {
        preparar(undefined);
        const { container } = render(<DadoPorAlvoEditor colecao="nada" itemId={7} />);
        expect(container.innerHTML).toBe('');
    });
    it('atualiza o texto quando o valor muda por fora (sync)', () => {
        preparar({ qtd: 2, faces: 6 });
        render(<DadoPorAlvoEditor colecao="poderes" itemId={7} />);
        React.act(() => { useStore.getState().updateFicha((f) => { f.poderes[0].dadoPorAlvo = { qtd: 5, faces: 12 }; }); });
        expect(campo().value).toBe('5d12');
    });
    it('dentro de FichaAlvoProvider grava na ficha do alvo e usa o salvar do alvo', () => {
        preparar(undefined);
        render(<FichaAlvoProvider nome="Vilao"><DadoPorAlvoEditor colecao="poderes" itemId={7} /></FichaAlvoProvider>);
        fireEvent.change(campo(), { target: { value: '2d6' } });
        fireEvent.blur(campo());
        expect(useStore.getState().personagens.Vilao.poderes[0].dadoPorAlvo).toEqual({ qtd: 2, faces: 6 });
        expect(poder().dadoPorAlvo).toBeUndefined();
        expect(salvarFichaAlvoSilencioso).toHaveBeenCalled();
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
});
