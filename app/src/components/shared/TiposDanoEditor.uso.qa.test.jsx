import React from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import TiposDanoEditor from './TiposDanoEditor';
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
const caixa = () => screen.queryByRole('checkbox');

const preparar = (tipos, extra = {}) => useStore.setState({
    meuNome: 'Heroi',
    minhaFicha: {
        ...base.minhaFicha,
        poderes: [{ id: 7, nome: 'Lamina', tiposDano: tipos, ...extra }],
        ataquesElementais: [{ id: 8, nome: 'Tec', tiposDano: tipos, ...extra }],
        inventario: [{ id: 9, nome: 'Espada', tiposDano: tipos, ...extra }],
    },
    personagens: { Vilao: { poderes: [{ id: 7, nome: 'Outra', tiposDano: ['cortante', 'perfurante'] }] } },
});

describe('TiposDanoEditor > tipo OU outro', () => {
    it('nao aparece com 0 ou 1 tipo', () => {
        preparar(undefined);
        const { unmount } = render(<TiposDanoEditor colecao="poderes" itemId={7} />);
        expect(caixa()).toBeNull(); unmount();
        preparar(['cortante']);
        render(<TiposDanoEditor colecao="poderes" itemId={7} />);
        expect(caixa()).toBeNull();
    });
    it('aparece em poderes e ataquesElementais com 2+ tipos', () => {
        preparar(['cortante', 'perfurante']);
        const { unmount } = render(<TiposDanoEditor colecao="poderes" itemId={7} />);
        expect(caixa()).toBeTruthy(); unmount();
        render(<TiposDanoEditor colecao="ataquesElementais" itemId={8} />);
        expect(caixa()).toBeTruthy();
    });
    it('nao aparece para inventario mesmo com 2+ tipos', () => {
        preparar(['cortante', 'perfurante']);
        render(<TiposDanoEditor colecao="inventario" itemId={9} />);
        expect(caixa()).toBeNull();
        expect(screen.getAllByRole('button').length).toBeGreaterThan(0);
    });
    it('tipos invalidos nao contam como 2', () => {
        preparar(['cortante', 'lixo']);
        render(<TiposDanoEditor colecao="poderes" itemId={7} />);
        expect(caixa()).toBeNull();
    });
    it('marcar grava true, salva; desmarcar apaga o campo', () => {
        preparar(['cortante', 'perfurante']);
        render(<TiposDanoEditor colecao="poderes" itemId={7} />);
        expect(caixa().checked).toBe(false);
        fireEvent.click(caixa());
        expect(useStore.getState().minhaFicha.poderes[0].tiposDanoEscolha).toBe(true);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(1);
        expect(caixa().checked).toBe(true);
        fireEvent.click(caixa());
        expect('tiposDanoEscolha' in useStore.getState().minhaFicha.poderes[0]).toBe(false);
        expect(salvarFichaSilencioso).toHaveBeenCalledTimes(2);
    });
    it('em tecnica grava na tecnica e nao no poder', () => {
        preparar(['cortante', 'perfurante']);
        render(<TiposDanoEditor colecao="ataquesElementais" itemId={8} />);
        fireEvent.click(caixa());
        expect(useStore.getState().minhaFicha.ataquesElementais[0].tiposDanoEscolha).toBe(true);
        expect(useStore.getState().minhaFicha.poderes[0].tiposDanoEscolha).toBeUndefined();
    });
    it('dentro de FichaAlvoProvider grava na ficha do alvo', () => {
        preparar(['cortante', 'perfurante']);
        render(<FichaAlvoProvider nome="Vilao"><TiposDanoEditor colecao="poderes" itemId={7} /></FichaAlvoProvider>);
        fireEvent.click(caixa());
        expect(useStore.getState().personagens.Vilao.poderes[0].tiposDanoEscolha).toBe(true);
        expect(useStore.getState().minhaFicha.poderes[0].tiposDanoEscolha).toBeUndefined();
        expect(salvarFichaAlvoSilencioso).toHaveBeenCalledWith('Vilao');
        expect(salvarFichaSilencioso).not.toHaveBeenCalled();
    });
    it('ao desmarcar um tipo ate sobrar 1, a caixa some', () => {
        preparar(['cortante', 'perfurante'], { tiposDanoEscolha: true });
        render(<TiposDanoEditor colecao="poderes" itemId={7} />);
        expect(caixa().checked).toBe(true);
        fireEvent.click(screen.getByRole('button', { name: /Perfurante/ }));
        expect(caixa()).toBeNull();
    });
});
